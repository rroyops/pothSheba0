import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { adaptSqlForPostgres } from './sqlPlaceholders.ts';
import type { AppDatabase } from './types.ts';

export const SRS_ERD_TABLE_NAMES = [
  'user_accounts',
  'categories',
  'location_data',
  'problem_reports',
  'supporting_evidence',
  'iot_sensors',
  'incoming_sensor_data',
  'ai_analysis_records',
  'alert_records',
  'maintenance_assignments',
  'maintenance_updates',
  'report_history',
] as const;

interface MigrationSpec {
  version: number;
  filename: string;
}

const MIGRATIONS: MigrationSpec[] = [
  { version: 1, filename: '001_initial_srs_schema.sql' },
  { version: 2, filename: '002_seed_categories.sql' },
  { version: 3, filename: '003_unique_normalized_phone.sql' },
  { version: 4, filename: '004_operational_security_tables.sql' },
];

const NORMALIZED_PHONE_EXPR = (colRef: string) => `CASE
  WHEN length(replace(replace(trim(${colRef}), ' ', ''), '-', '')) = 11
       AND substr(replace(replace(trim(${colRef}), ' ', ''), '-', ''), 1, 2) = '01'
  THEN '+880' || substr(replace(replace(trim(${colRef}), ' ', ''), '-', ''), 2)
  WHEN length(replace(replace(trim(${colRef}), ' ', ''), '-', '')) = 13
       AND substr(replace(replace(trim(${colRef}), ' ', ''), '-', ''), 1, 4) = '8801'
  THEN '+' || replace(replace(trim(${colRef}), ' ', ''), '-', '')
  ELSE replace(replace(trim(${colRef}), ' ', ''), '-', '')
END`;

async function applyUniqueNormalizedPhoneMigration(db: AppDatabase, sql: string): Promise<void> {
  const normExpr = NORMALIZED_PHONE_EXPR('phone');
  const dupSummary = await db.get<{ dup_groups: number }>(
    `SELECT COUNT(*) AS dup_groups
     FROM (
       SELECT ${normExpr} AS norm_phone
       FROM user_accounts
       GROUP BY norm_phone
       HAVING COUNT(*) > 1
     ) AS dup_check`
  );

  if ((dupSummary?.dup_groups ?? 0) === 0) {
    await db.exec(sql);
    return;
  }

  console.warn(
    `[migrate] Preserving ${dupSummary?.dup_groups} existing duplicate normalized phone group(s) in user_accounts while enforcing uniqueness for new changes.`
  );

  if (db.dialect === 'postgres') {
    const existingNorm = NORMALIZED_PHONE_EXPR('ua.phone');
    const newNorm = NORMALIZED_PHONE_EXPR('NEW.phone');
    await db.exec(`
      CREATE OR REPLACE FUNCTION fn_user_accounts_unique_norm_phone()
      RETURNS TRIGGER AS $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM user_accounts ua
          WHERE ua.user_id <> NEW.user_id
            AND (${existingNorm}) = (${newNorm})
        ) THEN
          RAISE EXCEPTION 'DUPLICATE_NORMALIZED_PHONE' USING ERRCODE = '23505';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;

      DROP TRIGGER IF EXISTS trg_user_accounts_unique_norm_phone ON user_accounts;
      CREATE TRIGGER trg_user_accounts_unique_norm_phone
      BEFORE INSERT OR UPDATE OF phone ON user_accounts
      FOR EACH ROW
      EXECUTE FUNCTION fn_user_accounts_unique_norm_phone();
    `);
    return;
  }

  const existingNorm = NORMALIZED_PHONE_EXPR('user_accounts.phone');
  const newNorm = NORMALIZED_PHONE_EXPR('NEW.phone');
  await db.exec(`
    CREATE TRIGGER IF NOT EXISTS trg_user_accounts_unique_norm_phone_insert
    BEFORE INSERT ON user_accounts
    FOR EACH ROW
    WHEN EXISTS (
      SELECT 1 FROM user_accounts
      WHERE (${existingNorm}) = (${newNorm})
    )
    BEGIN
      SELECT RAISE(ABORT, 'DUPLICATE_NORMALIZED_PHONE');
    END;

    CREATE TRIGGER IF NOT EXISTS trg_user_accounts_unique_norm_phone_update
    BEFORE UPDATE OF phone ON user_accounts
    FOR EACH ROW
    WHEN EXISTS (
      SELECT 1 FROM user_accounts
      WHERE user_accounts.user_id != NEW.user_id
        AND (${existingNorm}) = (${newNorm})
    )
    BEGIN
      SELECT RAISE(ABORT, 'DUPLICATE_NORMALIZED_PHONE');
    END;
  `);
}

async function listExistingTableNames(db: AppDatabase): Promise<string[]> {
  if (db.dialect === 'postgres') {
    const rows = await db.all<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'
       ORDER BY table_name ASC`
    );
    return rows.map((r) => r.table_name);
  }

  const rows = await db.all<{ name: string }>(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name ASC;`
  );
  return rows.map((r) => r.name);
}

export async function getCurrentSchemaVersion(db: AppDatabase): Promise<number> {
  const migTable =
    db.dialect === 'postgres'
      ? await db.get<{ name: string }>(
          `SELECT table_name AS name FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'schema_migrations'`
        )
      : await db.get<{ name: string }>(
          `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'`
        );

  let tableMax = 0;
  if (migTable) {
    const row = await db.get<{ max_version: number | null }>(
      `SELECT MAX(version) AS max_version FROM schema_migrations`
    );
    tableMax = Number(row?.max_version ?? 0);
  }

  if (db.dialect === 'sqlite') {
    const verRow = await db.get<{ user_version: number }>('PRAGMA user_version;');
    const pragmaVer = Number(verRow?.user_version ?? 0);
    return Math.max(tableMax, pragmaVer);
  }

  return tableMax;
}

export async function runMigrations(db: AppDatabase): Promise<{
  currentVersion: number;
  appliedVersions: number[];
  tables: string[];
}> {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  let currentVersion = await getCurrentSchemaVersion(db);
  const appliedVersions: number[] = [];
  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  const candidateDirs = [
    path.resolve(process.cwd(), 'server', 'db', 'migrations'),
    path.resolve(moduleDir, 'migrations'),
  ];
  const migrationsDir =
    candidateDirs.find((dir) => fs.existsSync(path.resolve(dir, MIGRATIONS[0].filename))) ??
    candidateDirs[0];

  for (const migration of MIGRATIONS) {
    if (migration.version <= currentVersion) {
      continue;
    }

    const sqlPath = path.resolve(migrationsDir, migration.filename);
    if (!sqlPath.startsWith(migrationsDir + path.sep)) {
      throw new Error(`Invalid migration path: ${migration.filename}`);
    }
    const rawSql = fs.readFileSync(sqlPath, 'utf8');
    const sql = db.dialect === 'postgres' ? adaptSqlForPostgres(rawSql) : rawSql;

    await db.transaction(async (tx) => {
      if (migration.version === 3) {
        await applyUniqueNormalizedPhoneMigration(tx, sql);
      } else {
        await tx.exec(sql);
      }

      await tx.run(
        `INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?) ON CONFLICT (version) DO NOTHING`,
        migration.version,
        new Date().toISOString()
      );

      if (tx.dialect === 'sqlite') {
        await tx.exec(`PRAGMA user_version = ${migration.version};`);
      }
    });

    currentVersion = migration.version;
    appliedVersions.push(migration.version);
  }

  const tables = await listExistingTableNames(db);

  return {
    currentVersion,
    appliedVersions,
    tables,
  };
}
