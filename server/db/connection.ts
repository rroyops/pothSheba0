import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { Pool, type PoolClient, types as pgTypes } from 'pg';
import { getServerConfig } from '../config/env.ts';
import { convertSqlitePlaceholdersToPg } from './sqlPlaceholders.ts';
import type { AppDatabase, RunResult } from './types.ts';

// Ensure PostgreSQL BIGINT (e.g. COUNT(*), SUM(...)) and NUMERIC parse as JS numbers
// to match standard JSON / numeric expectations across all PothSheba services.
pgTypes.setTypeParser(20, (value: string) => Number(value));
pgTypes.setTypeParser(1700, (value: string) => Number(value));

let sharedDb: AppDatabase | null = null;
let sharedDbKey: string | null = null;
let migrationPromise: Promise<void> | null = null;
let migratedDbRef: AppDatabase | null = null;

export function resolvePostgresConnectionString(explicitTarget?: string): string | null {
  if (explicitTarget) {
    const trimmed = explicitTarget.trim();
    if (trimmed.startsWith('postgres://') || trimmed.startsWith('postgresql://')) {
      return trimmed;
    }
    return null;
  }

  const candidates = [
    process.env.DATABASE_URL,
    process.env.POSTGRES_URL,
    process.env.POSTGRES_PRISMA_URL,
    process.env.POSTGRES_URL_NON_POOLING,
  ];
  for (const raw of candidates) {
    const trimmed = (raw ?? '').trim();
    if (trimmed.startsWith('postgres://') || trimmed.startsWith('postgresql://')) {
      return trimmed;
    }
  }
  return null;
}

export function isUniqueConstraintError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }
  const pgCode = (err as { code?: unknown }).code;
  if (pgCode === '23505') {
    return true;
  }
  const message = err instanceof Error ? err.message : String(err);
  return /UNIQUE constraint failed|duplicate key value/i.test(message);
}

class SqliteAppDatabase implements AppDatabase {
  readonly dialect = 'sqlite' as const;
  private readonly raw: DatabaseSync;

  constructor(raw: DatabaseSync) {
    this.raw = raw;
  }

  async get<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T | undefined> {
    const stmt = this.raw.prepare(sql);
    return stmt.get(...(params as SQLInputValue[])) as T | undefined;
  }

  async all<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]> {
    const stmt = this.raw.prepare(sql);
    return stmt.all(...(params as SQLInputValue[])) as T[];
  }

  async run(sql: string, ...params: unknown[]): Promise<RunResult> {
    const stmt = this.raw.prepare(sql);
    const info = stmt.run(...(params as SQLInputValue[]));
    return { changes: Number(info.changes ?? 0) };
  }

  async exec(sql: string): Promise<void> {
    this.raw.exec(sql);
  }

  async transaction<T>(fn: (tx: AppDatabase) => Promise<T>): Promise<T> {
    this.raw.exec('BEGIN IMMEDIATE;');
    try {
      const result = await fn(this);
      this.raw.exec('COMMIT;');
      return result;
    } catch (err) {
      try {
        this.raw.exec('ROLLBACK;');
      } catch {
        // Ignore rollback errors if transaction already aborted
      }
      throw err;
    }
  }

  async close(): Promise<void> {
    this.raw.close();
  }
}

class PgClientAdapter implements AppDatabase {
  readonly dialect = 'postgres' as const;
  private readonly client: PoolClient;

  constructor(client: PoolClient) {
    this.client = client;
  }

  async get<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T | undefined> {
    const pgSql = convertSqlitePlaceholdersToPg(sql);
    const res = await this.client.query(pgSql, params);
    return res.rows[0] as T | undefined;
  }

  async all<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]> {
    const pgSql = convertSqlitePlaceholdersToPg(sql);
    const res = await this.client.query(pgSql, params);
    return res.rows as T[];
  }

  async run(sql: string, ...params: unknown[]): Promise<RunResult> {
    const pgSql = convertSqlitePlaceholdersToPg(sql);
    const res = await this.client.query(pgSql, params);
    return { changes: Number(res.rowCount ?? 0) };
  }

  async exec(sql: string): Promise<void> {
    await this.client.query(sql);
  }

  async transaction<T>(fn: (tx: AppDatabase) => Promise<T>): Promise<T> {
    return fn(this);
  }

  async close(): Promise<void> {
    // Lifecycle managed by the parent Pool
  }
}

class PgAppDatabase implements AppDatabase {
  readonly dialect = 'postgres' as const;
  private readonly pool: Pool;

  constructor(connectionString: string) {
    let effectiveConnectionString = connectionString;
    let ssl: false | { rejectUnauthorized: boolean } | undefined;
    try {
      const parsed = new URL(connectionString);
      const sslMode = parsed.searchParams.get('sslmode')?.toLowerCase();
      const host = parsed.hostname.toLowerCase();
      if (sslMode === 'disable') {
        ssl = false;
      } else if (sslMode === 'verify-full') {
        ssl = { rejectUnauthorized: true };
      } else if (host !== 'localhost' && host !== '127.0.0.1' && host !== '::1') {
        ssl = { rejectUnauthorized: false };
        if (parsed.searchParams.has('sslmode')) {
          parsed.searchParams.delete('sslmode');
          effectiveConnectionString = parsed.toString();
        }
      }
    } catch {
      ssl = { rejectUnauthorized: false };
    }

    this.pool = new Pool({
      connectionString: effectiveConnectionString,
      max: process.env.VERCEL === '1' ? 5 : 10,
      idleTimeoutMillis: 15000,
      connectionTimeoutMillis: 10000,
      ...(ssl !== undefined ? { ssl } : {}),
    });
  }

  async get<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T | undefined> {
    const pgSql = convertSqlitePlaceholdersToPg(sql);
    const res = await this.pool.query(pgSql, params);
    return res.rows[0] as T | undefined;
  }

  async all<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]> {
    const pgSql = convertSqlitePlaceholdersToPg(sql);
    const res = await this.pool.query(pgSql, params);
    return res.rows as T[];
  }

  async run(sql: string, ...params: unknown[]): Promise<RunResult> {
    const pgSql = convertSqlitePlaceholdersToPg(sql);
    const res = await this.pool.query(pgSql, params);
    return { changes: Number(res.rowCount ?? 0) };
  }

  async exec(sql: string): Promise<void> {
    await this.pool.query(sql);
  }

  async transaction<T>(fn: (tx: AppDatabase) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const txAdapter = new PgClientAdapter(client);
      const result = await fn(txAdapter);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Ignore rollback errors
      }
      throw err;
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export function createDatabaseConnection(dbPathOrUrl?: string): AppDatabase {
  const pgUrl = resolvePostgresConnectionString(dbPathOrUrl);
  if (pgUrl) {
    return new PgAppDatabase(pgUrl);
  }

  const isVercelDeploymentRuntime =
    process.env.VERCEL === '1' &&
    process.env.NODE_ENV !== 'development' &&
    process.env.VERCEL_ENV !== 'development';

  if (isVercelDeploymentRuntime && dbPathOrUrl !== ':memory:') {
    throw new Error(
      'DATABASE_URL or POSTGRES_URL environment variable must be configured for persistent PostgreSQL storage on Vercel.'
    );
  }

  const targetPath = dbPathOrUrl ?? getServerConfig().databasePath;
  if (targetPath !== ':memory:') {
    const dir = path.dirname(targetPath);
    fs.mkdirSync(dir, { recursive: true });
  }

  const require = createRequire(import.meta.url);
  const sqliteModuleName = 'node:' + 'sqlite';
  const { DatabaseSync: RuntimeDatabaseSync } = require(sqliteModuleName) as typeof import('node:sqlite');
  const raw = new RuntimeDatabaseSync(targetPath);
  raw.exec('PRAGMA foreign_keys = ON;');
  if (targetPath !== ':memory:') {
    raw.exec('PRAGMA journal_mode = WAL;');
  }
  return new SqliteAppDatabase(raw);
}

export function getDatabase(): AppDatabase {
  const pgUrl = resolvePostgresConnectionString();
  const nextKey = pgUrl ? `pg:${pgUrl}` : `sqlite:${getServerConfig().databasePath}`;

  if (!sharedDb || sharedDbKey !== nextKey) {
    if (sharedDb) {
      void sharedDb.close().catch(() => {});
    }
    sharedDb = createDatabaseConnection();
    sharedDbKey = nextKey;
    migratedDbRef = null;
    migrationPromise = null;
  }
  return sharedDb;
}

export async function ensureDatabaseReady(): Promise<AppDatabase> {
  const db = getDatabase();
  if (migratedDbRef === db && migrationPromise) {
    await migrationPromise;
    return db;
  }

  if (!migrationPromise || migratedDbRef !== db) {
    migratedDbRef = db;
    const { runMigrations } = await import('./migrate.ts');
    migrationPromise = runMigrations(db).then(() => undefined);
  }

  try {
    await migrationPromise;
  } catch (err) {
    migrationPromise = null;
    migratedDbRef = null;
    throw err;
  }

  return db;
}

export async function closeDatabase(): Promise<void> {
  migrationPromise = null;
  migratedDbRef = null;
  if (sharedDb) {
    const current = sharedDb;
    sharedDb = null;
    sharedDbKey = null;
    await current.close();
  }
}
