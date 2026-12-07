import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import rootApiHandler from '../../api/index.ts';
import catchAllApiHandler from '../../api/[...route].ts';
import { CONFIRMED_PRODUCTION_ORIGIN, getServerConfig } from '../config/env.ts';
import {
  closeDatabase,
  createDatabaseConnection,
  isUniqueConstraintError,
  resolvePostgresConnectionString,
} from '../db/connection.ts';
import { runMigrations, SRS_ERD_TABLE_NAMES } from '../db/migrate.ts';
import { adaptSqlForPostgres, convertSqlitePlaceholdersToPg } from '../db/sqlPlaceholders.ts';
import { saveValidatedEvidenceFile } from '../security/uploadStorage.ts';

const SAMPLE_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c49444154789c636060600000000400012734270a0000000049454e44ae426082',
  'hex'
);

function extractCookiePair(res: Response): string {
  const setCookie = res.headers.get('set-cookie');
  assert.ok(setCookie, 'Expected Set-Cookie header');
  return setCookie.split(';')[0];
}

test('SQL placeholder translator and PostgreSQL DDL adapter preserve literals and comments', () => {
  const translated = convertSqlitePlaceholdersToPg(
    `SELECT * FROM problem_reports -- ignore ? in line comment\n` +
      `WHERE title = 'Is this ? literal''s test?' AND "col?" = ? /* ignore ? in block */ AND severity = ?`
  );
  assert.equal(
    translated,
    `SELECT * FROM problem_reports -- ignore ? in line comment\n` +
      `WHERE title = 'Is this ? literal''s test?' AND "col?" = $1 /* ignore ? in block */ AND severity = $2`
  );

  const ddl = adaptSqlForPostgres('CREATE TABLE t (lat REAL NOT NULL, REAL_VALUE REAL);');
  assert.equal(ddl, 'CREATE TABLE t (lat DOUBLE PRECISION NOT NULL, REAL_VALUE DOUBLE PRECISION);');
});

test('All SQL migrations adapt cleanly for PostgreSQL without SQLite-only syntax', () => {
  const migrationsDir = path.join(process.cwd(), 'server', 'db', 'migrations');
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  assert.equal(files.length, 4);

  for (const file of files) {
    const raw = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    const adapted = adaptSqlForPostgres(raw);
    assert.equal(/\bPRAGMA\b/i.test(adapted), false, `${file} contains PRAGMA`);
    assert.equal(/\bAUTOINCREMENT\b/i.test(adapted), false, `${file} contains AUTOINCREMENT`);
    assert.equal(/\bINSERT\s+OR\b/i.test(adapted), false, `${file} contains INSERT OR`);
    assert.equal(/\bdatetime\s*\(/i.test(adapted), false, `${file} contains SQLite datetime()`);
    assert.equal(/\bREAL\b/.test(adapted), false, `${file} still contains REAL type`);
  }

  const m3 = fs.readFileSync(path.join(migrationsDir, '003_unique_normalized_phone.sql'), 'utf8');
  assert.match(m3, /ON user_accounts \(\(\s*CASE/i);
  assert.match(m3, /END\s*\)\);/i);

  const supabaseSql = fs.readFileSync(
    path.join(process.cwd(), 'server', 'db', 'supabase_full_schema.sql'),
    'utf8'
  );
  assert.match(supabaseSql, /^[\s\S]*BEGIN;/m);
  assert.match(supabaseSql, /COMMIT;\s*$/);
  assert.equal(/\bDROP\s+TABLE\b|\bDELETE\s+FROM\b|\bTRUNCATE\b/i.test(supabaseSql), false);
  assert.equal(/\bPRAGMA\b|\bAUTOINCREMENT\b|\bINSERT\s+OR\b|\bREAL\b/i.test(supabaseSql), false);
  for (const tableName of [
    ...SRS_ERD_TABLE_NAMES,
    'schema_migrations',
    'revoked_sessions',
    'governance_audit_logs',
    'rate_limit_buckets',
  ]) {
    assert.match(
      supabaseSql,
      new RegExp(`CREATE TABLE IF NOT EXISTS ${tableName}\\b`),
      `supabase_full_schema.sql missing table ${tableName}`
    );
  }
  assert.match(supabaseSql, /idx_user_accounts_normalized_phone/);
  assert.match(supabaseSql, /ON CONFLICT \(category_id\) DO NOTHING/);
});

test('Postgres connection string resolution, unique error matching, Vercel runtime guards, and vercel.json config', async () => {
  const prevEnv = {
    DATABASE_URL: process.env.DATABASE_URL,
    POSTGRES_URL: process.env.POSTGRES_URL,
    POSTGRES_PRISMA_URL: process.env.POSTGRES_PRISMA_URL,
    POSTGRES_URL_NON_POOLING: process.env.POSTGRES_URL_NON_POOLING,
    VERCEL: process.env.VERCEL,
    VERCEL_ENV: process.env.VERCEL_ENV,
    NODE_ENV: process.env.NODE_ENV,
    SESSION_SECRET: process.env.SESSION_SECRET,
    CORS_ALLOWED_ORIGINS: process.env.CORS_ALLOWED_ORIGINS,
    BLOB_READ_WRITE_TOKEN: process.env.BLOB_READ_WRITE_TOKEN,
  };

  try {
    process.env.DATABASE_URL = 'postgresql://user:pass@ep-demo.us-east-1.aws.neon.tech/neondb?sslmode=require';
    process.env.POSTGRES_URL = 'postgres://fallback:pass@host/db';
    assert.equal(
      resolvePostgresConnectionString(),
      'postgresql://user:pass@ep-demo.us-east-1.aws.neon.tech/neondb?sslmode=require'
    );

    delete process.env.DATABASE_URL;
    assert.equal(resolvePostgresConnectionString(), 'postgres://fallback:pass@host/db');

    delete process.env.POSTGRES_URL;
    assert.equal(resolvePostgresConnectionString(), null);
    assert.equal(resolvePostgresConnectionString('/tmp/local.sqlite'), null);

    assert.equal(isUniqueConstraintError({ code: '23505', message: 'duplicate key value' }), true);
    assert.equal(isUniqueConstraintError(new Error('UNIQUE constraint failed: user_accounts.email')), true);
    assert.equal(isUniqueConstraintError(new Error('Something else failed')), false);

    // Development mode (including vercel dev with VERCEL=1 + VERCEL_ENV=development) requires NO production secrets
    process.env.VERCEL = '1';
    process.env.VERCEL_ENV = 'development';
    process.env.NODE_ENV = 'development';
    delete process.env.SESSION_SECRET;
    delete process.env.BLOB_READ_WRITE_TOKEN;
    delete process.env.CORS_ALLOWED_ORIGINS;
    const devConfig = getServerConfig();
    assert.equal(devConfig.isProduction, false);
    assert.ok(devConfig.sessionSecret.length >= 32);
    assert.ok(devConfig.corsAllowedOrigins.includes(CONFIRMED_PRODUCTION_ORIGIN));
    assert.equal(devConfig.corsAllowedOrigins.includes('*'), false);

    // Production/preview Vercel deployment runtime requires Postgres URL and Blob token
    process.env.VERCEL_ENV = 'production';
    process.env.NODE_ENV = 'production';
    assert.throws(
      () => createDatabaseConnection(),
      /DATABASE_URL or POSTGRES_URL environment variable must be configured/i
    );
    await assert.rejects(
      () => saveValidatedEvidenceFile('/tmp/uploads', 'image/png', SAMPLE_PNG_BUFFER),
      /BLOB_READ_WRITE_TOKEN environment variable must be configured/i
    );

    const vercelConfig = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), 'vercel.json'), 'utf8')
    ) as {
      functions?: Record<string, { includeFiles?: string; maxDuration?: number }>;
      rewrites?: Array<{ source: string; destination: string }>;
    };
    assert.equal(vercelConfig.functions?.['api/**/*.ts']?.includeFiles, 'server/db/migrations/*.sql');
    assert.ok(
      vercelConfig.rewrites?.some((r) => r.destination === '/index.html' && r.source.includes('(?!api'))
    );
  } finally {
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = v;
      }
    }
  }
});

test('Vercel serverless entrypoints handle /api routing, pre-parsed req.body, RBAC, uploads, and DB session revocation', async (t) => {
  const dataRoot = path.join(process.cwd(), 'data');
  fs.mkdirSync(dataRoot, { recursive: true });
  const tempDir = fs.mkdtempSync(path.join(dataRoot, 'test-vercel-fn-'));
  const dbPath = path.join(tempDir, 'vercel-fn.sqlite');
  const uploadsDir = path.join(tempDir, 'uploads');

  const prevEnv = {
    DATABASE_PATH: process.env.DATABASE_PATH,
    UPLOADS_DIR: process.env.UPLOADS_DIR,
    SESSION_SECRET: process.env.SESSION_SECRET,
    DATABASE_URL: process.env.DATABASE_URL,
    POSTGRES_URL: process.env.POSTGRES_URL,
    BLOB_READ_WRITE_TOKEN: process.env.BLOB_READ_WRITE_TOKEN,
    VERCEL: process.env.VERCEL,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  };

  delete process.env.DATABASE_URL;
  delete process.env.POSTGRES_URL;
  delete process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.VERCEL;
  delete process.env.GEMINI_API_KEY;
  process.env.DATABASE_PATH = dbPath;
  process.env.UPLOADS_DIR = uploadsDir;
  process.env.SESSION_SECRET = 'pothsheba_vercel_serverless_fn_secret_123456';

  await closeDatabase();
  const seedDb = createDatabaseConnection(dbPath);
  await runMigrations(seedDb);
  await seedDb.close();

  const server = http.createServer(async (req, res) => {
    const reqUrl = req.url ?? '/';
    // Simulate @vercel/node pre-parsed JSON body when special test header is present
    if (req.headers['x-simulate-preparsed-json'] === '1') {
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      const rawText = Buffer.concat(chunks).toString('utf8');
      (req as http.IncomingMessage & { body?: unknown }).body = rawText ? JSON.parse(rawText) : {};
    }

    if (reqUrl === '/' || reqUrl === '/api') {
      await rootApiHandler(req, res);
    } else {
      await catchAllApiHandler(req, res);
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once('listening', () => resolve());
    server.once('error', (err) => reject(err));
    server.listen(0, '127.0.0.1');
  });

  t.after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closeDatabase();
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = v;
      }
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  // 1. Root /api handler returns JSON 404 (not HTML)
  const rootRes = await fetch(`${baseUrl}/`);
  assert.equal(rootRes.status, 404);
  assert.match(rootRes.headers.get('content-type') ?? '', /application\/json/);

  // 2. Catch-all health endpoint reports schemaVersion 4
  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  const healthJson = (await healthRes.json()) as {
    status: string;
    database: { connected: boolean; schemaVersion: number };
  };
  assert.equal(healthJson.status, 'ok');
  assert.equal(healthJson.database.connected, true);
  assert.equal(healthJson.database.schemaVersion, 4);

  // 3. Bootstrap Admin with simulated @vercel/node pre-parsed req.body (readableEnded=true)
  const bootRes = await fetch(`${baseUrl}/api/auth/bootstrap-admin`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'PothSheba-SPA',
      'x-simulate-preparsed-json': '1',
    },
    body: JSON.stringify({
      full_name: 'Vercel Serverless Admin',
      email: 'serverless.admin@pothsheba.bd',
      phone: '+8801715000001',
      password: 'ServerlessAdmin!2026',
    }),
  });
  assert.equal(bootRes.status, 201);
  const adminCookie = extractCookiePair(bootRes);

  // 4. Citizen Signup + role escalation defense + RBAC check
  const escalatedRes = await fetch(`${baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'PothSheba-SPA',
    },
    body: JSON.stringify({
      full_name: 'Escalation Test',
      email: 'esc@pothsheba.bd',
      phone: '+8801715000099',
      password: 'CitizenPass!2026',
      role: 'administrator',
    }),
  });
  assert.equal(escalatedRes.status, 403);

  const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'PothSheba-SPA',
    },
    body: JSON.stringify({
      full_name: 'Tasnim Rahman',
      email: 'tasnim.serverless@pothsheba.bd',
      phone: '+8801715000002',
      password: 'CitizenPass!2026',
    }),
  });
  assert.equal(signupRes.status, 201);
  const citizenCookie = extractCookiePair(signupRes);

  assert.equal(
    (await fetch(`${baseUrl}/api/admin/users`, { headers: { Cookie: citizenCookie } })).status,
    403
  );
  assert.equal(
    (await fetch(`${baseUrl}/api/admin/users`, { headers: { Cookie: adminCookie } })).status,
    200
  );

  // 5. Report creation + evidence upload + evidence download via serverless catch-all handler
  const form = new FormData();
  form.append('title', 'Dhanmondi 27 Broken Road Surface');
  form.append('description', 'Waterlogged pothole blocking morning commuter lane.');
  form.append('category_id', 'cat_pothole');
  form.append('latitude', '23.7515');
  form.append('longitude', '90.3765');
  form.append('address', 'Road 27, Dhanmondi');
  form.append('area_name', 'Dhanmondi, Dhaka');
  form.append('evidence', new Blob([SAMPLE_PNG_BUFFER], { type: 'image/png' }), 'dhanmondi.png');

  const createReportRes = await fetch(`${baseUrl}/api/reports`, {
    method: 'POST',
    headers: {
      Cookie: citizenCookie,
      'X-Requested-With': 'PothSheba-SPA',
    },
    body: form,
  });
  assert.equal(createReportRes.status, 201);
  const createdBody = (await createReportRes.json()) as {
    report: {
      report_id: string;
      evidence: Array<{ evidence_id: string }>;
    };
  };
  assert.ok(createdBody.report.report_id);
  assert.equal(createdBody.report.evidence.length, 1);

  const evRes = await fetch(
    `${baseUrl}/api/reports/${createdBody.report.report_id}/evidence/${createdBody.report.evidence[0].evidence_id}`,
    { headers: { Cookie: citizenCookie } }
  );
  assert.equal(evRes.status, 200);
  const evBytes = Buffer.from(await evRes.arrayBuffer());
  assert.deepEqual(evBytes, SAMPLE_PNG_BUFFER);

  // 6. Logout persists session revocation in DB revoked_sessions table
  const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: {
      Cookie: citizenCookie,
      'Content-Type': 'application/json',
      'X-Requested-With': 'PothSheba-SPA',
    },
    body: JSON.stringify({}),
  });
  assert.equal(logoutRes.status, 200);

  const inspectDb = createDatabaseConnection(dbPath);
  try {
    const revRow = await inspectDb.get<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM revoked_sessions`);
    assert.equal(Number(revRow?.cnt ?? 0), 1);
  } finally {
    await inspectDb.close();
  }

  const meAfterLogout = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: citizenCookie },
  });
  assert.equal(meAfterLogout.status, 401);
});
