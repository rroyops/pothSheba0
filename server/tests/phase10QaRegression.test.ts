import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApiApp } from '../../server.ts';
import { closeDatabase, createDatabaseConnection } from '../db/connection.ts';
import { runMigrations } from '../db/migrate.ts';
import { resetSessionRevocationCacheForTests, SESSION_COOKIE_NAME } from '../security/session.ts';
import { TRANSLATIONS } from '../../src/i18n/translations.ts';
import { getAccessibleNavItems } from '../../src/utils/rbac.ts';

function extractCookiePair(res: Response, name = SESSION_COOKIE_NAME): string {
  const setCookie = res.headers.get('set-cookie');
  assert.ok(setCookie, 'Expected Set-Cookie header');
  return setCookie.split(';')[0];
}

function jsonHeaders(cookie?: string) {
  return {
    'Content-Type': 'application/json',
    'X-Requested-With': 'PothSheba-SPA',
    ...(cookie ? { Cookie: cookie } : {}),
  };
}

function collectDiffsAndEmpties(
  bnVal: unknown,
  enVal: unknown,
  prefix = ''
): { diffs: string[]; emptyBn: string[]; emptyEn: string[] } {
  const diffs: string[] = [];
  const emptyBn: string[] = [];
  const emptyEn: string[] = [];

  if (typeof bnVal === 'string' && typeof enVal === 'string') {
    if (!bnVal.trim()) emptyBn.push(prefix);
    if (!enVal.trim()) emptyEn.push(prefix);
    return { diffs, emptyBn, emptyEn };
  }

  if (Array.isArray(bnVal) && Array.isArray(enVal)) {
    if (bnVal.length !== enVal.length) {
      diffs.push(`${prefix}: array length ${bnVal.length} !== ${enVal.length}`);
    }
    const maxLen = Math.min(bnVal.length, enVal.length);
    for (let i = 0; i < maxLen; i += 1) {
      const sub = collectDiffsAndEmpties(bnVal[i], enVal[i], `${prefix}[${i}]`);
      diffs.push(...sub.diffs);
      emptyBn.push(...sub.emptyBn);
      emptyEn.push(...sub.emptyEn);
    }
    return { diffs, emptyBn, emptyEn };
  }

  if (
    bnVal &&
    enVal &&
    typeof bnVal === 'object' &&
    typeof enVal === 'object' &&
    !Array.isArray(bnVal) &&
    !Array.isArray(enVal)
  ) {
    const bnKeys = Object.keys(bnVal as Record<string, unknown>);
    const enKeys = Object.keys(enVal as Record<string, unknown>);
    for (const k of bnKeys) {
      if (!(k in (enVal as Record<string, unknown>))) diffs.push(`${prefix}.${k} missing in en`);
    }
    for (const k of enKeys) {
      if (!(k in (bnVal as Record<string, unknown>))) diffs.push(`${prefix}.${k} missing in bn`);
    }
    for (const k of bnKeys) {
      if (k in (enVal as Record<string, unknown>)) {
        const sub = collectDiffsAndEmpties(
          (bnVal as Record<string, unknown>)[k],
          (enVal as Record<string, unknown>)[k],
          prefix ? `${prefix}.${k}` : k
        );
        diffs.push(...sub.diffs);
        emptyBn.push(...sub.emptyBn);
        emptyEn.push(...sub.emptyEn);
      }
    }
    return { diffs, emptyBn, emptyEn };
  }

  if (typeof bnVal !== typeof enVal) {
    diffs.push(`${prefix}: type mismatch (${typeof bnVal} vs ${typeof enVal})`);
  }

  return { diffs, emptyBn, emptyEn };
}

test('Phase 10 QA: Bangla and English translation dictionaries have 100% key parity, non-empty strings, and validation/rate-limit error coverage', () => {
  const { diffs, emptyBn, emptyEn } = collectDiffsAndEmpties(TRANSLATIONS.bn, TRANSLATIONS.en);
  assert.deepEqual(diffs, [], `Expected identical bn/en keys, got: ${diffs.join('; ')}`);
  assert.deepEqual(emptyBn, [], `Expected no empty bn strings, got: ${emptyBn.join('; ')}`);
  assert.deepEqual(emptyEn, [], `Expected no empty en strings, got: ${emptyEn.join('; ')}`);

  for (const lang of ['bn', 'en'] as const) {
    const dict = TRANSLATIONS[lang];
    assert.ok(dict.auth.errors.RATE_LIMIT_EXCEEDED, `${lang} missing auth.errors.RATE_LIMIT_EXCEEDED`);
    assert.ok(dict.iotAi.errors.RATE_LIMIT_EXCEEDED, `${lang} missing iotAi.errors.RATE_LIMIT_EXCEEDED`);

    const sensorCodes = [
      'INVALID_SENSOR_ID',
      'INVALID_SENSOR_TYPE',
      'INVALID_SOURCE_TYPE',
      'INVALID_SENSOR_STATUS',
      'INVALID_REPORT_ID',
      'INVALID_READING_ID',
      'INVALID_DATA_TYPE',
      'INVALID_UNIT',
      'INVALID_TIMESTAMP',
      'INVALID_SENSOR_VALUE',
    ];
    for (const code of sensorCodes) {
      assert.ok(dict.iotAi.errors[code], `${lang} missing iotAi.errors.${code}`);
    }
  }
});

test('Phase 10 QA: Guest and all 6 stakeholder roles receive expected 200/403 status codes across SPA endpoints with zero 404/500 responses', async () => {
  const dataRoot = path.join(process.cwd(), 'data');
  fs.mkdirSync(dataRoot, { recursive: true });
  const tempDir = fs.mkdtempSync(path.join(dataRoot, 'test-phase10-'));
  const uploadsDir = path.join(tempDir, 'uploads');

  const prevDbPath = process.env.DATABASE_PATH;
  const prevUploadsDir = process.env.UPLOADS_DIR;
  const prevSecret = process.env.SESSION_SECRET;
  const prevGeminiKey = process.env.GEMINI_API_KEY;

  process.env.DATABASE_PATH = path.join(tempDir, 'phase10-qa.sqlite');
  process.env.UPLOADS_DIR = uploadsDir;
  process.env.SESSION_SECRET = 'pothsheba_phase10_qa_regression_test_secret_0123456';
  delete process.env.GEMINI_API_KEY;

  await closeDatabase();
  resetSessionRevocationCacheForTests();
  const db = createDatabaseConnection(process.env.DATABASE_PATH);
  await runMigrations(db);
  await db.close();

  const app = createApiApp({
    rateLimits: {
      login: { max: 40, windowMs: 60_000 },
      signup: { max: 40, windowMs: 60_000 },
      passwordOps: { max: 40, windowMs: 60_000 },
      ai: { max: 40, windowMs: 60_000 },
      iot: { max: 40, windowMs: 60_000 },
    },
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', () => resolve());
    server.once('error', (err) => reject(err));
  });

  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  try {
    // 1. Guest SPA checks
    assert.equal((await fetch(`${baseUrl}/api/health`)).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/auth/session`)).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/map/reports`)).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/categories`)).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/dashboard/overview`)).status, 401);

    // 2. Bootstrap Admin + create other 5 stakeholder accounts
    const bootRes = await fetch(`${baseUrl}/api/auth/bootstrap-admin`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({
        full_name: 'Phase10 Admin',
        email: 'admin10@pothsheba.bd',
        phone: '+8801710000001',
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
      const cRes = await fetch(`${baseUrl}/api/admin/users`, {
        method: 'POST',
        headers: jsonHeaders(adminCookie),
        body: JSON.stringify({
          full_name,
          email,
          phone,
          password: 'StaffPass!2026',
          role,
          account_status: 'active',
        }),
      });
      assert.equal(cRes.status, 201);
      const lRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify({ email, password: 'StaffPass!2026' }),
      });
      assert.equal(lRes.status, 200);
      return extractCookiePair(lRes);
    };

    const roleCookies: Record<string, string> = {
      administrator: adminCookie,
      citizen: await createAndLogin('Citizen Ten', 'citizen10@pothsheba.bd', '+8801710000002', 'citizen'),
      municipal_authority: await createAndLogin(
        'Municipal Ten',
        'municipal10@pothsheba.bd',
        '+8801710000003',
        'municipal_authority'
      ),
      maintenance_team: await createAndLogin(
        'Maint Ten',
        'maint10@pothsheba.bd',
        '+8801710000004',
        'maintenance_team'
      ),
      traffic_safety: await createAndLogin(
        'Traffic Ten',
        'traffic10@pothsheba.bd',
        '+8801710000005',
        'traffic_safety'
      ),
      iot_data_team: await createAndLogin(
        'IoT Ten',
        'iot10@pothsheba.bd',
        '+8801710000006',
        'iot_data_team'
      ),
    };

    // 3. Matrix check of every SPA GET endpoint for all 6 roles
    const endpointMatrix: Array<{
      path: string;
      allowedRoles: string[];
    }> = [
      {
        path: '/api/dashboard/overview',
        allowedRoles: [
          'citizen',
          'municipal_authority',
          'maintenance_team',
          'traffic_safety',
          'administrator',
          'iot_data_team',
        ],
      },
      {
        path: '/api/reports',
        allowedRoles: [
          'citizen',
          'municipal_authority',
          'maintenance_team',
          'traffic_safety',
          'administrator',
        ],
      },
      {
        path: '/api/monitoring/waterlogging',
        allowedRoles: [
          'citizen',
          'municipal_authority',
          'maintenance_team',
          'traffic_safety',
          'administrator',
        ],
      },
      {
        path: '/api/monitoring/hazards',
        allowedRoles: [
          'citizen',
          'municipal_authority',
          'maintenance_team',
          'traffic_safety',
          'administrator',
        ],
      },
      {
        path: '/api/alerts',
        allowedRoles: [
          'citizen',
          'municipal_authority',
          'maintenance_team',
          'traffic_safety',
          'administrator',
          'iot_data_team',
        ],
      },
      {
        path: '/api/iot/sensors',
        allowedRoles: ['municipal_authority', 'traffic_safety', 'administrator', 'iot_data_team'],
      },
      {
        path: '/api/iot/readings?limit=10',
        allowedRoles: ['municipal_authority', 'traffic_safety', 'administrator', 'iot_data_team'],
      },
      {
        path: '/api/ai/status',
        allowedRoles: [
          'municipal_authority',
          'traffic_safety',
          'administrator',
          'iot_data_team',
          'maintenance_team',
        ],
      },
      {
        path: '/api/ai/analyses',
        allowedRoles: [
          'municipal_authority',
          'traffic_safety',
          'administrator',
          'iot_data_team',
          'maintenance_team',
        ],
      },
      {
        path: '/api/ai/report-candidates',
        allowedRoles: [
          'municipal_authority',
          'traffic_safety',
          'administrator',
          'iot_data_team',
          'maintenance_team',
        ],
      },
      {
        path: '/api/authority/reports',
        allowedRoles: ['municipal_authority', 'traffic_safety', 'administrator'],
      },
      {
        path: '/api/maintenance/teams',
        allowedRoles: ['municipal_authority', 'administrator'],
      },
      {
        path: '/api/maintenance/assignments',
        allowedRoles: ['maintenance_team', 'municipal_authority', 'administrator'],
      },
      {
        path: '/api/analytics',
        allowedRoles: ['municipal_authority', 'traffic_safety', 'administrator'],
      },
      {
        path: '/api/admin/users',
        allowedRoles: ['administrator'],
      },
      {
        path: '/api/admin/audit-history',
        allowedRoles: ['administrator'],
      },
    ];

    for (const [role, cookie] of Object.entries(roleCookies)) {
      // Check RBAC sidebar nav items align cleanly
      const navIds = getAccessibleNavItems(role as Parameters<typeof getAccessibleNavItems>[0]).map(
        (n) => n.id
      );
      assert.ok(navIds.includes('overview'), `Role ${role} should have overview nav`);

      for (const ep of endpointMatrix) {
        const res = await fetch(`${baseUrl}${ep.path}`, {
          headers: { Cookie: cookie },
        });
        const expected = ep.allowedRoles.includes(role) ? 200 : 403;
        assert.equal(
          res.status,
          expected,
          `Role ${role} on ${ep.path} expected ${expected}, got ${res.status}`
        );
      }
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closeDatabase();
    resetSessionRevocationCacheForTests();
    if (prevDbPath === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = prevDbPath;
    if (prevUploadsDir === undefined) delete process.env.UPLOADS_DIR;
    else process.env.UPLOADS_DIR = prevUploadsDir;
    if (prevSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = prevSecret;
    if (prevGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevGeminiKey;
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
