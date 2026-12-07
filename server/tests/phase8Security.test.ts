import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApiApp, type CreateApiAppOptions } from '../../server.ts';
import { validateSessionSecret } from '../config/env.ts';
import { closeDatabase, createDatabaseConnection } from '../db/connection.ts';
import { runMigrations } from '../db/migrate.ts';
import { resolveRateLimitConfig } from '../middleware/rateLimitMiddleware.ts';
import {
  resetSessionRevocationCacheForTests,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from '../security/session.ts';

function extractCookiePair(res: Response, name = SESSION_COOKIE_NAME): string {
  const setCookie = res.headers.get('set-cookie');
  assert.ok(setCookie, 'Expected Set-Cookie header');
  const firstSegment = setCookie.split(';')[0];
  assert.ok(firstSegment.startsWith(`${name}=`), `Expected cookie ${name}`);
  return firstSegment;
}

function apiHeaders(cookie?: string, extra?: Record<string, string>) {
  return {
    'Content-Type': 'application/json',
    'X-Requested-With': 'PothSheba-SPA',
    ...(cookie ? { Cookie: cookie } : {}),
    ...(extra ?? {}),
  };
}

async function startIsolatedSecurityServer(appOptions?: CreateApiAppOptions) {
  const dataRoot = path.join(process.cwd(), 'data');
  fs.mkdirSync(dataRoot, { recursive: true });
  const tempDir = fs.mkdtempSync(path.join(dataRoot, 'test-phase8-'));
  const uploadsDir = path.join(tempDir, 'uploads');
  const prevDbPath = process.env.DATABASE_PATH;
  const prevUploadsDir = process.env.UPLOADS_DIR;
  const prevSecret = process.env.SESSION_SECRET;

  process.env.DATABASE_PATH = path.join(tempDir, 'phase8-security.sqlite');
  process.env.UPLOADS_DIR = uploadsDir;
  process.env.SESSION_SECRET = 'pothsheba_phase8_security_test_secret_0123456789';

  await closeDatabase();
  resetSessionRevocationCacheForTests();
  const db = createDatabaseConnection(process.env.DATABASE_PATH);
  await runMigrations(db);
  await db.close();

  const app = createApiApp(appOptions);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', () => resolve());
    server.once('error', (err) => reject(err));
  });

  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  return {
    baseUrl,
    tempDir,
    dbPath: process.env.DATABASE_PATH,
    sessionSecret: process.env.SESSION_SECRET,
    cleanup: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await closeDatabase();
      resetSessionRevocationCacheForTests();
      if (prevDbPath === undefined) delete process.env.DATABASE_PATH;
      else process.env.DATABASE_PATH = prevDbPath;
      if (prevUploadsDir === undefined) delete process.env.UPLOADS_DIR;
      else process.env.UPLOADS_DIR = prevUploadsDir;
      if (prevSecret === undefined) delete process.env.SESSION_SECRET;
      else process.env.SESSION_SECRET = prevSecret;
      fs.rmSync(tempDir, { recursive: true, force: true });
    },
  };
}

function forgeSignedToken(
  payload: Record<string, unknown>,
  secret: string
): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

test('SESSION_SECRET validation rejects missing, short, and placeholder secrets in production without leaking secret values', () => {
  assert.throws(
    () => validateSessionSecret(undefined, true),
    /must be configured in production/i
  );
  assert.throws(
    () => validateSessionSecret('', true),
    /must be configured in production/i
  );

  const placeholder = 'REPLACE_WITH_SECURE_RANDOM_SECRET_AT_LEAST_16_CHARS';
  assert.throws(
    () => validateSessionSecret(placeholder, true),
    (err: Error) => !err.message.includes(placeholder) && /placeholder|predictable/i.test(err.message)
  );

  const shortProdSecret = 'short_prod_secret_under_32_ch';
  assert.throws(
    () => validateSessionSecret(shortProdSecret, true),
    (err: Error) =>
      !err.message.includes(shortProdSecret) && /at least 32 characters/i.test(err.message)
  );

  const repeatingSecret = 'a'.repeat(40);
  assert.throws(
    () => validateSessionSecret(repeatingSecret, true),
    (err: Error) => !err.message.includes(repeatingSecret)
  );

  const validProdSecret = 'v9K#xP2mQ7wR4tL8zB5nC1jH6fD3sA0e';
  assert.equal(validateSessionSecret(validProdSecret, true), validProdSecret);

  // Non-production rejects explicit placeholders/short secrets, but allows unset ephemeral secret
  const shortDevSecret = 'too_short_123';
  assert.throws(
    () => validateSessionSecret(shortDevSecret, false),
    (err: Error) => !err.message.includes(shortDevSecret)
  );
  const devFallback = validateSessionSecret(undefined, false);
  assert.ok(devFallback.length >= 32);
});

test('Session security: expiration, tampered signatures, durable logout revocation, cookie flags, and role-change invalidation', async () => {
  const env = await startIsolatedSecurityServer();
  const { baseUrl, sessionSecret } = env;

  try {
    const bootRes = await fetch(`${baseUrl}/api/auth/bootstrap-admin`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        full_name: 'Security Admin',
        email: 'sec-admin@pothsheba.bd',
        phone: '+8801712000001',
        password: 'AdminPass!2026',
      }),
    });
    assert.equal(bootRes.status, 201);
    const adminCookie = extractCookiePair(bootRes);
    const adminSetCookie = bootRes.headers.get('set-cookie') ?? '';
    assert.ok(adminSetCookie.includes('HttpOnly'));
    assert.ok(adminSetCookie.includes('SameSite=Lax'));

    // HTTPS forwarded requests receive Secure; SameSite=None; Partitioned flags
    const userRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: apiHeaders(undefined, { 'X-Forwarded-Proto': 'https' }),
      body: JSON.stringify({
        full_name: 'Citizen One',
        email: 'citizen1@pothsheba.bd',
        phone: '+8801712000002',
        password: 'CitizenPass!2026',
      }),
    });
    assert.equal(userRes.status, 201);
    const citizenCookie = extractCookiePair(userRes);
    const httpsSetCookie = userRes.headers.get('set-cookie') ?? '';
    assert.ok(httpsSetCookie.includes('Secure'));
    assert.ok(httpsSetCookie.includes('SameSite=None'));
    assert.ok(httpsSetCookie.includes('Partitioned'));
    const citizenBody = (await userRes.json()) as { user: { user_id: string } };

    // Expired token rejected cleanly
    const now = Math.floor(Date.now() / 1000);
    const expiredToken = forgeSignedToken(
      {
        sid: crypto.randomBytes(24).toString('hex'),
        uid: citizenBody.user.user_id,
        role: 'citizen',
        iat: now - 7200,
        exp: now - 10,
      },
      sessionSecret
    );
    const validRawToken = decodeURIComponent(citizenCookie.split('=')[1]);
    const [encodedPart, sigPart] = validRawToken.split('.');
    const tamperedPayload = Buffer.from(
      JSON.stringify({
        sid: crypto.randomBytes(24).toString('hex'),
        uid: citizenBody.user.user_id,
        role: 'administrator',
        iat: now,
        exp: now + 3600,
      }),
      'utf8'
    ).toString('base64url');

    const checkVerifyDb = createDatabaseConnection(env.dbPath);
    try {
      assert.equal(await verifySessionToken(checkVerifyDb, expiredToken), null);
      const expiredMe = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Cookie: `${SESSION_COOKIE_NAME}=${expiredToken}` },
      });
      assert.equal(expiredMe.status, 401);

      // Tampered signature / payload rejected cleanly
      assert.equal(await verifySessionToken(checkVerifyDb, `${tamperedPayload}.${sigPart}`), null);
      assert.equal(await verifySessionToken(checkVerifyDb, `${encodedPart}.invalid_signature`), null);
    } finally {
      await checkVerifyDb.close();
    }
    const tamperedMe = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: `${SESSION_COOKIE_NAME}=${tamperedPayload}.${sigPart}` },
    });
    assert.equal(tamperedMe.status, 401);

    // Logout revokes Citizen One's session and persists across cache reload (simulated restart)
    // while preserving Admin's valid session!
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: apiHeaders(citizenCookie),
      body: JSON.stringify({}),
    });
    assert.equal(logoutRes.status, 200);
    const logoutCookieHeader = logoutRes.headers.get('set-cookie') ?? '';
    assert.ok(logoutCookieHeader.includes('Max-Age=0'));
    assert.ok(logoutCookieHeader.includes('Expires=Thu, 01 Jan 1970 00:00:00 GMT'));

    // Simulate process restart clearing in-memory revocation cache
    resetSessionRevocationCacheForTests();

    const postRestartLoggedOutMe = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: citizenCookie },
    });
    assert.equal(postRestartLoggedOutMe.status, 401);

    const postRestartAdminMe = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(postRestartAdminMe.status, 200);

    // Role change in DB invalidates stale session token immediately
    const reloginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        email: 'citizen1@pothsheba.bd',
        password: 'CitizenPass!2026',
      }),
    });
    assert.equal(reloginRes.status, 200);
    const citizenBeforeRoleChange = extractCookiePair(reloginRes);

    const roleUpdateRes = await fetch(
      `${baseUrl}/api/admin/users/${citizenBody.user.user_id}`,
      {
        method: 'PATCH',
        headers: apiHeaders(adminCookie),
        body: JSON.stringify({ role: 'municipal_authority' }),
      }
    );
    assert.equal(roleUpdateRes.status, 200);

    const staleRoleMe = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: citizenBeforeRoleChange },
    });
    assert.equal(staleRoleMe.status, 401);
  } finally {
    await env.cleanup();
  }
});

test('Rate limiting enforces configurable HTTP 429 on login, signup, password-sensitive ops, AI, and IoT without breaking normal reporting or dashboard', async () => {
  const prevEnvMax = process.env.RATE_LIMIT_LOGIN_MAX;
  process.env.RATE_LIMIT_LOGIN_MAX = '7';
  try {
    const resolvedFromEnv = resolveRateLimitConfig();
    assert.equal(resolvedFromEnv.login.max, 7);
  } finally {
    if (prevEnvMax === undefined) delete process.env.RATE_LIMIT_LOGIN_MAX;
    else process.env.RATE_LIMIT_LOGIN_MAX = prevEnvMax;
  }

  const env = await startIsolatedSecurityServer({
    rateLimits: {
      login: { max: 3, windowMs: 60_000 },
      signup: { max: 2, windowMs: 60_000 },
      passwordOps: { max: 2, windowMs: 60_000 },
      ai: { max: 2, windowMs: 60_000 },
      iot: { max: 3, windowMs: 60_000 },
    },
  });
  const { baseUrl } = env;

  try {
    // 1. passwordOps rate limit on bootstrap-admin / admin user creation (max 2)
    const bootRes = await fetch(`${baseUrl}/api/auth/bootstrap-admin`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        full_name: 'Rate Admin',
        email: 'rate-admin@pothsheba.bd',
        phone: '+8801713000001',
        password: 'AdminPass!2026',
      }),
    });
    assert.equal(bootRes.status, 201);
    const adminCookie = extractCookiePair(bootRes);

    // 2nd admin user create succeeds, 3rd hits 429 on shared passwordOps bucket
    const createIotRes = await fetch(`${baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: apiHeaders(adminCookie),
      body: JSON.stringify({
        full_name: 'Rate IoT User',
        email: 'rate-iot@pothsheba.bd',
        phone: '+8801713000002',
        password: 'StaffPass!2026',
        role: 'iot_data_team',
      }),
    });
    assert.equal(createIotRes.status, 201);

    const passwordRateLimited = await fetch(`${baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: apiHeaders(adminCookie),
      body: JSON.stringify({
        full_name: 'Extra User',
        email: 'rate-extra@pothsheba.bd',
        phone: '+8801713000003',
        password: 'StaffPass!2026',
        role: 'citizen',
      }),
    });
    assert.equal(passwordRateLimited.status, 429);
    const pw429Body = (await passwordRateLimited.json()) as {
      code: string;
      retryAfterSeconds: number;
    };
    assert.equal(pw429Body.code, 'RATE_LIMIT_EXCEEDED');
    assert.ok(pw429Body.retryAfterSeconds >= 1);
    assert.ok(passwordRateLimited.headers.get('retry-after'));

    // 2. signup rate limit (max 2)
    const s1 = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        full_name: 'Rate Citizen 1',
        email: 'rc1@pothsheba.bd',
        phone: '+8801713000010',
        password: 'CitizenPass!2026',
      }),
    });
    assert.equal(s1.status, 201);
    const citizenCookie = extractCookiePair(s1);

    const s2 = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        full_name: 'Rate Citizen 2',
        email: 'rc2@pothsheba.bd',
        phone: '+8801713000011',
        password: 'CitizenPass!2026',
      }),
    });
    assert.equal(s2.status, 201);

    const s3 = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        full_name: 'Rate Citizen 3',
        email: 'rc3@pothsheba.bd',
        phone: '+8801713000012',
        password: 'CitizenPass!2026',
      }),
    });
    assert.equal(s3.status, 429);
    assert.equal(((await s3.json()) as { code: string }).code, 'RATE_LIMIT_EXCEEDED');

    // 3. login rate limit (max 3): login iot user first (count=1), then fail twice, 4th gets 429
    const iotLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        email: 'rate-iot@pothsheba.bd',
        password: 'StaffPass!2026',
      }),
    });
    assert.equal(iotLogin.status, 200);
    const iotCookie = extractCookiePair(iotLogin);

    for (let i = 0; i < 2; i += 1) {
      const badAttempt = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify({
          email: 'rc1@pothsheba.bd',
          password: 'WrongPassword!',
        }),
      });
      assert.equal(badAttempt.status, 401);
    }

    const login429 = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        email: 'rc1@pothsheba.bd',
        password: 'CitizenPass!2026',
      }),
    });
    assert.equal(login429.status, 429);
    assert.equal(((await login429.json()) as { code: string }).code, 'RATE_LIMIT_EXCEEDED');

    // 4. Legitimate report submission and dashboard overview remain unaffected (never 429)
    const createdReportIds: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      const form = new FormData();
      form.append('title', `Legitimate Report Number ${i + 1}`);
      form.append('description', 'Normal citizen report submission must remain smooth.');
      form.append('category_id', 'cat_pothole');
      form.append('latitude', '23.8069');
      form.append('longitude', '90.3687');
      form.append('address', 'Mirpur Road');
      form.append('area_name', 'Dhaka');
      const repRes = await fetch(`${baseUrl}/api/reports`, {
        method: 'POST',
        headers: { Cookie: citizenCookie, 'X-Requested-With': 'PothSheba-SPA' },
        body: form,
      });
      assert.equal(repRes.status, 201);
      const repBody = (await repRes.json()) as { report: { report_id: string } };
      createdReportIds.push(repBody.report.report_id);

      const dashRes = await fetch(`${baseUrl}/api/dashboard/overview`, {
        headers: { Cookie: citizenCookie },
      });
      assert.equal(dashRes.status, 200);
    }

    // 5. AI analyze rate limit (max 2)
    for (let i = 0; i < 2; i += 1) {
      const aiRes = await fetch(`${baseUrl}/api/ai/analyze`, {
        method: 'POST',
        headers: apiHeaders(adminCookie),
        body: JSON.stringify({ report_id: createdReportIds[i] }),
      });
      assert.equal(aiRes.status, 201);
    }
    const ai429 = await fetch(`${baseUrl}/api/ai/analyze`, {
      method: 'POST',
      headers: apiHeaders(adminCookie),
      body: JSON.stringify({ report_id: createdReportIds[2] }),
    });
    assert.equal(ai429.status, 429);
    assert.equal(((await ai429.json()) as { code: string }).code, 'RATE_LIMIT_EXCEEDED');

    // 6. IoT ingest rate limit (max 3)
    const regSensor = await fetch(`${baseUrl}/api/iot/sensors`, {
      method: 'POST',
      headers: apiHeaders(iotCookie),
      body: JSON.stringify({
        sensor_id: 'IOT-RATE-01',
        sensor_type: 'water_depth',
        source_type: 'physical_iot',
        sensor_status: 'online',
        latitude: 23.8069,
        longitude: 90.3687,
        address: 'Mirpur 10',
        area_name: 'Dhaka',
      }),
    });
    assert.equal(regSensor.status, 201);

    for (let i = 0; i < 3; i += 1) {
      const ingestRes = await fetch(`${baseUrl}/api/iot/ingest`, {
        method: 'POST',
        headers: apiHeaders(iotCookie),
        body: JSON.stringify({
          sensor_id: 'IOT-RATE-01',
          reading_id: `RD-RATE-${i + 1}`,
          data_type: 'water_depth',
          value: 10 + i,
          unit: 'cm',
        }),
      });
      assert.equal(ingestRes.status, 201);
    }

    const iot429 = await fetch(`${baseUrl}/api/iot/ingest`, {
      method: 'POST',
      headers: apiHeaders(iotCookie),
      body: JSON.stringify({
        sensor_id: 'IOT-RATE-01',
        reading_id: 'RD-RATE-4',
        data_type: 'water_depth',
        value: 22,
        unit: 'cm',
      }),
    });
    assert.equal(iot429.status, 429);
    assert.equal(((await iot429.json()) as { code: string }).code, 'RATE_LIMIT_EXCEEDED');
  } finally {
    await env.cleanup();
  }
});

test('Database integrity: normalized phone uniqueness blocks formatting variants and safe migration preserves legacy duplicates', async () => {
  const env = await startIsolatedSecurityServer();
  const { baseUrl, dbPath } = env;

  try {
    const signup1 = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        full_name: 'Phone Owner',
        email: 'phone1@pothsheba.bd',
        phone: '+880 1711-000055',
        password: 'Password123!',
      }),
    });
    assert.equal(signup1.status, 201);
    const body1 = (await signup1.json()) as { user: { phone: string } };
    assert.equal(body1.user.phone, '+8801711000055');

    for (const [idx, variant] of ['+8801711000055', '01711-000055', '8801711000055'].entries()) {
      const dupRes = await fetch(`${baseUrl}/api/auth/signup`, {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify({
          full_name: `Duplicate ${idx}`,
          email: `dup${idx}@pothsheba.bd`,
          phone: variant,
          password: 'Password123!',
        }),
      });
      assert.equal(dupRes.status, 409);
      assert.equal(((await dupRes.json()) as { code: string }).code, 'DUPLICATE_PHONE');
    }

    // Verify DB unique index enforces uniqueness directly at DB layer too
    const checkDb = createDatabaseConnection(dbPath);
    await assert.rejects(async () => {
      await checkDb.run(
        `INSERT INTO user_accounts (user_id, full_name, email, phone, password_hash, role, account_status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        'usr_raw_dup',
        'Direct SQL Bypass',
        'rawdup@pothsheba.bd',
        '01711 000055',
        'scrypt$salt$hash',
        'citizen',
        'active',
        new Date().toISOString()
      );
    });
    await checkDb.close();
  } finally {
    await env.cleanup();
  }

  // Test legacy DB migration safety when pre-existing duplicate normalized phone records already exist
  const legacyDb = createDatabaseConnection(':memory:');
  try {
    const schemaSql = fs.readFileSync(
      path.resolve(process.cwd(), 'server', 'db', 'migrations', '001_initial_srs_schema.sql'),
      'utf8'
    );
    const seedSql = fs.readFileSync(
      path.resolve(process.cwd(), 'server', 'db', 'migrations', '002_seed_categories.sql'),
      'utf8'
    );
    await legacyDb.exec(schemaSql);
    await legacyDb.exec(seedSql);
    await legacyDb.exec('PRAGMA user_version = 2;');

    // Insert legacy duplicate normalized phone rows before v3 migration
    await legacyDb.run(
      `INSERT INTO user_accounts (user_id, full_name, email, phone, password_hash, role, account_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      'leg_1',
      'Legacy One',
      'leg1@test.bd',
      '+8801711000077',
      'scrypt$a$b',
      'citizen',
      'active',
      '2026-01-01T00:00:00Z'
    );
    await legacyDb.run(
      `INSERT INTO user_accounts (user_id, full_name, email, phone, password_hash, role, account_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      'leg_2',
      'Legacy Two',
      'leg2@test.bd',
      '01711-000077',
      'scrypt$c$d',
      'citizen',
      'active',
      '2026-01-02T00:00:00Z'
    );

    const migResult = await runMigrations(legacyDb);
    assert.equal(migResult.currentVersion, 4);

    // Existing duplicate user accounts must be preserved untouched
    const countRow = (await legacyDb.get<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM user_accounts`
    ))!;
    assert.equal(countRow.cnt, 2);

    // Subsequent duplicate normalized phone insert is still blocked at DB trigger level
    await assert.rejects(async () => {
      await legacyDb.run(
        `INSERT INTO user_accounts (user_id, full_name, email, phone, password_hash, role, account_status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        'leg_3',
        'New Dup',
        'leg3@test.bd',
        '+880 1711 000077',
        'scrypt$e$f',
        'citizen',
        'active',
        '2026-01-03T00:00:00Z'
      );
    }, /DUPLICATE_NORMALIZED_PHONE/);
  } finally {
    await legacyDb.close();
  }
});

test('Authorization regression: 6-role permissions, citizen report isolation, maintenance task isolation, unauthenticated rejection, and IoT browser-abuse/CSRF guards', async () => {
  const env = await startIsolatedSecurityServer();
  const { baseUrl } = env;

  try {
    const bootRes = await fetch(`${baseUrl}/api/auth/bootstrap-admin`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        full_name: 'AuthZ Admin',
        email: 'authz-admin@pothsheba.bd',
        phone: '+8801714000001',
        password: 'AdminPass!2026',
      }),
    });
    assert.equal(bootRes.status, 201);
    const adminCookie = extractCookiePair(bootRes);

    const createAndLogin = async (
      full_name: string,
      email: string,
      phone: string,
      role: string
    ) => {
      const createRes = await fetch(`${baseUrl}/api/admin/users`, {
        method: 'POST',
        headers: apiHeaders(adminCookie),
        body: JSON.stringify({
          full_name,
          email,
          phone,
          password: 'StaffPass!2026',
          role,
          account_status: 'active',
        }),
      });
      assert.equal(createRes.status, 201);
      const userObj = (await createRes.json()) as { user: { user_id: string } };

      const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify({ email, password: 'StaffPass!2026' }),
      });
      assert.equal(loginRes.status, 200);
      return { cookie: extractCookiePair(loginRes), userId: userObj.user.user_id };
    };

    const municipal = await createAndLogin('Municipal', 'm@pothsheba.bd', '+8801714000002', 'municipal_authority');
    const maint1 = await createAndLogin('Crew One', 'm1@pothsheba.bd', '+8801714000003', 'maintenance_team');
    const maint2 = await createAndLogin('Crew Two', 'm2@pothsheba.bd', '+8801714000004', 'maintenance_team');
    const traffic = await createAndLogin('Traffic', 't@pothsheba.bd', '+8801714000005', 'traffic_safety');
    const iot = await createAndLogin('IoT Team', 'i@pothsheba.bd', '+8801714000006', 'iot_data_team');

    const signUpCitizen = async (name: string, email: string, phone: string) => {
      const res = await fetch(`${baseUrl}/api/auth/signup`, {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify({ full_name: name, email, phone, password: 'CitizenPass!2026' }),
      });
      assert.equal(res.status, 201);
      return extractCookiePair(res);
    };

    const citizenA = await signUpCitizen('Citizen Alpha', 'ca@pothsheba.bd', '+8801714000010');
    const citizenB = await signUpCitizen('Citizen Beta', 'cb@pothsheba.bd', '+8801714000011');

    // Citizen A submits a private report
    const reportForm = new FormData();
    reportForm.append('title', 'Private Citizen A Pothole Report');
    reportForm.append('description', 'Detailed private report with exact coordinates for testing.');
    reportForm.append('category_id', 'cat_pothole');
    reportForm.append('latitude', '23.8069');
    reportForm.append('longitude', '90.3687');
    reportForm.append('address', 'Mirpur 10');
    reportForm.append('area_name', 'Dhaka');
    const repCreate = await fetch(`${baseUrl}/api/reports`, {
      method: 'POST',
      headers: { Cookie: citizenA, 'X-Requested-With': 'PothSheba-SPA' },
      body: reportForm,
    });
    assert.equal(repCreate.status, 201);
    const reportId = ((await repCreate.json()) as { report: { report_id: string } }).report.report_id;

    // Citizen B cannot read Citizen A's private report
    assert.equal(
      (await fetch(`${baseUrl}/api/reports/${reportId}`, { headers: { Cookie: citizenB } })).status,
      403
    );

    // Assign report strictly to Maintenance Crew One
    const assignRes = await fetch(`${baseUrl}/api/maintenance/assignments`, {
      method: 'POST',
      headers: apiHeaders(municipal.cookie),
      body: JSON.stringify({
        report_id: reportId,
        assigned_to: maint1.userId,
        due_date: '2026-12-30',
        remarks: 'Dispatch Crew One',
      }),
    });
    assert.equal(assignRes.status, 201);
    const assignmentId = ((await assignRes.json()) as { assignment: { assignment_id: string } })
      .assignment.assignment_id;

    // Crew One sees the assignment; Crew Two sees zero assignments and gets 403 updating Crew One's task or viewing unassigned report
    const maint1Queue = (await (
      await fetch(`${baseUrl}/api/maintenance/assignments`, { headers: { Cookie: maint1.cookie } })
    ).json()) as { assignments: Array<{ assignment_id: string }> };
    assert.equal(maint1Queue.assignments.length, 1);

    const maint2Queue = (await (
      await fetch(`${baseUrl}/api/maintenance/assignments`, { headers: { Cookie: maint2.cookie } })
    ).json()) as { assignments: Array<{ assignment_id: string }> };
    assert.equal(maint2Queue.assignments.length, 0);

    const maint2Hijack = await fetch(`${baseUrl}/api/maintenance/assignments/${assignmentId}/updates`, {
      method: 'POST',
      headers: apiHeaders(maint2.cookie),
      body: JSON.stringify({ update_type: 'progress', remarks: 'Unauthorized hijack attempt' }),
    });
    assert.equal(maint2Hijack.status, 403);

    assert.equal(
      (await fetch(`${baseUrl}/api/reports/${reportId}`, { headers: { Cookie: maint2.cookie } })).status,
      403
    );

    // Unauthenticated requests rejected across protected endpoints
    assert.equal((await fetch(`${baseUrl}/api/dashboard/overview`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/authority/reports`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/maintenance/assignments`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/analytics`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/admin/users`)).status, 401);

    // Verify all 6 SRS roles retain their core authorized endpoints
    assert.equal((await fetch(`${baseUrl}/api/reports`, { headers: { Cookie: citizenA } })).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/authority/reports`, { headers: { Cookie: municipal.cookie } })).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/authority/reports`, { headers: { Cookie: traffic.cookie } })).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/monitoring/hazards`, { headers: { Cookie: traffic.cookie } })).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/iot/sensors`, { headers: { Cookie: iot.cookie } })).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/analytics`, { headers: { Cookie: adminCookie } })).status, 200);

    // Register a sensor as IoT Team
    const sensorRes = await fetch(`${baseUrl}/api/iot/sensors`, {
      method: 'POST',
      headers: apiHeaders(iot.cookie),
      body: JSON.stringify({
        sensor_id: 'IOT-AUTHZ-01',
        sensor_type: 'water_depth',
        source_type: 'physical_iot',
        sensor_status: 'online',
        latitude: 23.8069,
        longitude: 90.3687,
        address: 'Mirpur 10',
        area_name: 'Dhaka',
      }),
    });
    assert.equal(sensorRes.status, 201);

    // IoT ingestion security: unauthenticated 401, non-IoT roles 403, cross-origin browser CSRF attempt 403
    const unauthIngest = await fetch(`${baseUrl}/api/iot/ingest`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        sensor_id: 'IOT-AUTHZ-01',
        data_type: 'water_depth',
        value: 20,
        unit: 'cm',
      }),
    });
    assert.equal(unauthIngest.status, 401);

    for (const nonIotCookie of [citizenA, municipal.cookie, maint1.cookie, traffic.cookie]) {
      const forbiddenIngest = await fetch(`${baseUrl}/api/iot/ingest`, {
        method: 'POST',
        headers: apiHeaders(nonIotCookie),
        body: JSON.stringify({
          sensor_id: 'IOT-AUTHZ-01',
          data_type: 'water_depth',
          value: 20,
          unit: 'cm',
        }),
      });
      assert.equal(forbiddenIngest.status, 403);
    }

    const csrfIngestAttempt = await fetch(`${baseUrl}/api/iot/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: iot.cookie,
        Origin: 'https://evil-attacker.example',
      },
      body: JSON.stringify({
        sensor_id: 'IOT-AUTHZ-01',
        data_type: 'water_depth',
        value: 25,
        unit: 'cm',
      }),
    });
    assert.equal(csrfIngestAttempt.status, 403);
    assert.equal(
      ((await csrfIngestAttempt.json()) as { code: string }).code,
      'CSRF_ORIGIN_MISMATCH'
    );

    const validIngest = await fetch(`${baseUrl}/api/iot/ingest`, {
      method: 'POST',
      headers: apiHeaders(iot.cookie),
      body: JSON.stringify({
        sensor_id: 'IOT-AUTHZ-01',
        data_type: 'water_depth',
        value: 25,
        unit: 'cm',
      }),
    });
    assert.equal(validIngest.status, 201);
  } finally {
    await env.cleanup();
  }
});
