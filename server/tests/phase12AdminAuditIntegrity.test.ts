import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApiApp } from '../../server.ts';
import { NAV_ITEMS } from '../../src/config/navigation.ts';
import { SRS_REQUIREMENTS } from '../../src/config/srsFoundationData.ts';
import { TRANSLATIONS } from '../../src/i18n/translations.ts';
import { getAccessibleNavItems } from '../../src/utils/rbac.ts';
import { closeDatabase, createDatabaseConnection } from '../db/connection.ts';
import { runMigrations } from '../db/migrate.ts';

function extractCookieValue(res: Response, name = 'pothsheba_sid'): string {
  const setCookie = res.headers.get('set-cookie');
  assert.ok(setCookie, `Expected Set-Cookie header for ${name}`);
  return setCookie.split(';')[0];
}

function jsonHeaders(cookie?: string, requestId?: string) {
  return {
    'Content-Type': 'application/json',
    'X-Requested-With': 'PothSheba-SPA',
    ...(cookie ? { Cookie: cookie } : {}),
    ...(requestId ? { 'X-Request-Id': requestId } : {}),
  };
}

async function startIsolatedPhase12Server() {
  const dataRoot = path.join(process.cwd(), 'data');
  fs.mkdirSync(dataRoot, { recursive: true });
  const tempDir = fs.mkdtempSync(path.join(dataRoot, 'test-phase12-'));
  const dbPath = path.join(tempDir, 'phase12-test.sqlite');
  const uploadsDir = path.join(tempDir, 'uploads');

  const prevDbPath = process.env.DATABASE_PATH;
  const prevUploadsDir = process.env.UPLOADS_DIR;
  const prevSecret = process.env.SESSION_SECRET;
  const prevGemini = process.env.GEMINI_API_KEY;

  process.env.DATABASE_PATH = dbPath;
  process.env.UPLOADS_DIR = uploadsDir;
  process.env.SESSION_SECRET = 'pothsheba_phase12_super_secret_key_987654321';
  delete process.env.GEMINI_API_KEY;

  await closeDatabase();
  const db = createDatabaseConnection(dbPath);
  await runMigrations(db);
  await db.close();

  const app = createApiApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', () => resolve());
    server.once('error', (err) => reject(err));
  });

  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  return {
    baseUrl,
    dbPath,
    cleanup: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await closeDatabase();
      if (prevDbPath === undefined) delete process.env.DATABASE_PATH;
      else process.env.DATABASE_PATH = prevDbPath;
      if (prevUploadsDir === undefined) delete process.env.UPLOADS_DIR;
      else process.env.UPLOADS_DIR = prevUploadsDir;
      if (prevSecret === undefined) delete process.env.SESSION_SECRET;
      else process.env.SESSION_SECRET = prevSecret;
      if (prevGemini === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevGemini;
      fs.rmSync(tempDir, { recursive: true, force: true });
    },
  };
}

function collectKeyPaths(obj: unknown, prefix = ''): string[] {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return [prefix];
  }
  const paths: string[] = [];
  for (const key of Object.keys(obj as Record<string, unknown>).sort()) {
    const nextPrefix = prefix ? `${prefix}.${key}` : key;
    const val = (obj as Record<string, unknown>)[key];
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      paths.push(...collectKeyPaths(val, nextPrefix));
    } else {
      paths.push(nextPrefix);
    }
  }
  return paths;
}

test('Phase 12 Admin Panel Data Integrity, Governance Audit Trail, Self-Protection & IoT/AI Truthfulness', async (t) => {
  const srv = await startIsolatedPhase12Server();
  t.after(async () => {
    await srv.cleanup();
  });

  // 1. Bootstrap Administrator with explicit correlation ID
  const adminPassword = 'AdminSecretPassword!2026';
  const bootstrapRes = await fetch(`${srv.baseUrl}/api/auth/bootstrap-admin`, {
    method: 'POST',
    headers: jsonHeaders(undefined, 'req-bootstrap-001'),
    body: JSON.stringify({
      full_name: 'Primary System Admin',
      email: 'admin1@pothsheba.bd',
      phone: '+8801712000001',
      password: adminPassword,
    }),
  });
  assert.equal(bootstrapRes.status, 201);
  assert.equal(bootstrapRes.headers.get('x-request-id'), 'req-bootstrap-001');
  const adminCookie = extractCookieValue(bootstrapRes);
  const admin1Body = (await bootstrapRes.json()) as { user: { user_id: string } };
  const admin1Id = admin1Body.user.user_id;

  // 2. Create additional accounts across roles & statuses
  const userSpecs = [
    {
      full_name: 'Second Administrator',
      email: 'admin2@pothsheba.bd',
      phone: '+8801712000002',
      role: 'administrator',
      account_status: 'active',
    },
    {
      full_name: 'Alpha Municipal Officer',
      email: 'alpha.mun@pothsheba.bd',
      phone: '+8801712000003',
      role: 'municipal_authority',
      account_status: 'active',
    },
    {
      full_name: 'Beta Field Maintenance',
      email: 'beta.maint@pothsheba.bd',
      phone: '+8801712000004',
      role: 'maintenance_team',
      account_status: 'active',
    },
    {
      full_name: 'Gamma Traffic Inspector',
      email: 'gamma.traffic@pothsheba.bd',
      phone: '+8801712000005',
      role: 'traffic_safety',
      account_status: 'pending',
    },
    {
      full_name: 'Delta IoT Engineer',
      email: 'delta.iot@pothsheba.bd',
      phone: '+8801712000006',
      role: 'iot_data_team',
      account_status: 'active',
    },
  ];

  const createdUserIds: Record<string, string> = {};
  for (const spec of userSpecs) {
    const res = await fetch(`${srv.baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: jsonHeaders(adminCookie, `req-create-${spec.role}`),
      body: JSON.stringify({ ...spec, password: 'StakeholderPass!2026' }),
    });
    assert.equal(res.status, 201);
    const json = (await res.json()) as { user: { user_id: string } };
    createdUserIds[spec.email] = json.user.user_id;
  }

  // 3. Verify Admin User Directory search, filters, sorting, pagination & summary counts
  const dirAllRes = await fetch(`${srv.baseUrl}/api/admin/users?page=1&page_size=2&sort=name_asc`, {
    headers: jsonHeaders(adminCookie),
  });
  assert.equal(dirAllRes.status, 200);
  const dirPage1 = (await dirAllRes.json()) as {
    users: Array<{ user_id: string; full_name: string; role: string }>;
    total: number;
    summary: {
      total_users: number;
      active_users: number;
      pending_users: number;
      suspended_users: number;
    };
    pagination: { page: number; page_size: number; total_pages: number };
  };
  assert.equal(dirPage1.total, 6);
  assert.equal(dirPage1.users.length, 2);
  assert.equal(dirPage1.users[0].full_name, 'Alpha Municipal Officer');
  assert.equal(dirPage1.users[1].full_name, 'Beta Field Maintenance');
  assert.equal(dirPage1.summary.total_users, 6);
  assert.equal(dirPage1.summary.active_users, 5);
  assert.equal(dirPage1.summary.pending_users, 1);
  assert.equal(dirPage1.summary.suspended_users, 0);
  assert.equal(dirPage1.pagination.total_pages, 3);
  assert.equal(JSON.stringify(dirPage1).includes('password_hash'), false);

  const dirFilterRes = await fetch(
    `${srv.baseUrl}/api/admin/users?role=traffic_safety&account_status=pending&q=Gamma`,
    { headers: jsonHeaders(adminCookie) }
  );
  assert.equal(dirFilterRes.status, 200);
  const dirFiltered = (await dirFilterRes.json()) as typeof dirPage1;
  assert.equal(dirFiltered.total, 1);
  assert.equal(dirFiltered.users[0].full_name, 'Gamma Traffic Inspector');

  // 4. Verify Self-Protection even when 2 active admins exist
  const selfRoleRes = await fetch(`${srv.baseUrl}/api/admin/users/${admin1Id}`, {
    method: 'PATCH',
    headers: jsonHeaders(adminCookie),
    body: JSON.stringify({ role: 'citizen' }),
  });
  assert.equal(selfRoleRes.status, 403);
  assert.equal(((await selfRoleRes.json()) as { code: string }).code, 'SELF_ROLE_CHANGE_FORBIDDEN');

  const selfSuspendRes = await fetch(`${srv.baseUrl}/api/admin/users/${admin1Id}`, {
    method: 'PATCH',
    headers: jsonHeaders(adminCookie),
    body: JSON.stringify({ account_status: 'suspended' }),
  });
  assert.equal(selfSuspendRes.status, 403);
  assert.equal(((await selfSuspendRes.json()) as { code: string }).code, 'SELF_SUSPEND_FORBIDDEN');

  // 5. Verify non-admin cannot call /api/admin/*
  const munLoginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({
      email: 'alpha.mun@pothsheba.bd',
      password: 'StakeholderPass!2026',
    }),
  });
  assert.equal(munLoginRes.status, 200);
  const munCookie = extractCookieValue(munLoginRes);

  const nonAdminUsersRes = await fetch(`${srv.baseUrl}/api/admin/users`, {
    headers: jsonHeaders(munCookie),
  });
  assert.equal(nonAdminUsersRes.status, 403);

  const nonAdminAuditRes = await fetch(`${srv.baseUrl}/api/admin/audit-history`, {
    headers: jsonHeaders(munCookie),
  });
  assert.equal(nonAdminAuditRes.status, 403);

  // 6. Verify immediate session invalidation when Admin changes user's role or status
  const roleChangeRes = await fetch(
    `${srv.baseUrl}/api/admin/users/${createdUserIds['alpha.mun@pothsheba.bd']}`,
    {
      method: 'PATCH',
      headers: jsonHeaders(adminCookie, 'req-role-change-01'),
      body: JSON.stringify({ role: 'maintenance_team' }),
    }
  );
  assert.equal(roleChangeRes.status, 200);

  // Old municipal session cookie must fail immediately because role changed
  const staleSessionRes = await fetch(`${srv.baseUrl}/api/auth/me`, {
    headers: jsonHeaders(munCookie),
  });
  assert.equal(staleSessionRes.status, 401);

  // Re-login reflects updated role; then suspend and verify session immediately fails
  const munReLoginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({
      email: 'alpha.mun@pothsheba.bd',
      password: 'StakeholderPass!2026',
    }),
  });
  assert.equal(munReLoginRes.status, 200);
  const newMunBody = (await munReLoginRes.json()) as { user: { role: string } };
  assert.equal(newMunBody.user.role, 'maintenance_team');
  const updatedCookie = extractCookieValue(munReLoginRes);

  const suspendUserRes = await fetch(
    `${srv.baseUrl}/api/admin/users/${createdUserIds['alpha.mun@pothsheba.bd']}`,
    {
      method: 'PATCH',
      headers: jsonHeaders(adminCookie, 'req-suspend-01'),
      body: JSON.stringify({ account_status: 'suspended' }),
    }
  );
  assert.equal(suspendUserRes.status, 200);

  const suspendedMeRes = await fetch(`${srv.baseUrl}/api/auth/me`, {
    headers: jsonHeaders(updatedCookie),
  });
  assert.equal(suspendedMeRes.status, 401);

  // 7. IoT sensor registration + status toggle + simulated seed + 0 AI records honesty
  const iotLoginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({
      email: 'delta.iot@pothsheba.bd',
      password: 'StakeholderPass!2026',
    }),
  });
  assert.equal(iotLoginRes.status, 200);
  const iotCookie = extractCookieValue(iotLoginRes);

  const seedSimRes = await fetch(`${srv.baseUrl}/api/iot/sensors/seed-simulated`, {
    method: 'POST',
    headers: jsonHeaders(iotCookie, 'req-seed-iot-01'),
    body: JSON.stringify({}),
  });
  assert.equal(seedSimRes.status, 201);

  const regSensorRes = await fetch(`${srv.baseUrl}/api/iot/sensors`, {
    method: 'POST',
    headers: jsonHeaders(iotCookie, 'req-reg-iot-01'),
    body: JSON.stringify({
      sensor_id: 'IOT-P12-PHYS-01',
      sensor_type: 'water_depth',
      source_type: 'physical_iot',
      sensor_status: 'online',
      latitude: 23.78,
      longitude: 90.41,
      address: 'Gulshan Avenue Watchpoint',
      area_name: 'Gulshan, Dhaka',
    }),
  });
  assert.equal(regSensorRes.status, 201);

  const toggleOfflineRes = await fetch(`${srv.baseUrl}/api/iot/sensors/IOT-P12-PHYS-01`, {
    method: 'PATCH',
    headers: jsonHeaders(iotCookie, 'req-offline-iot-01'),
    body: JSON.stringify({ sensor_status: 'offline' }),
  });
  assert.equal(toggleOfflineRes.status, 200);

  const offlineIngestRes = await fetch(`${srv.baseUrl}/api/iot/ingest`, {
    method: 'POST',
    headers: jsonHeaders(iotCookie, 'req-failed-ingest-01'),
    body: JSON.stringify({
      sensor_id: 'IOT-P12-PHYS-01',
      source_type: 'physical_iot',
      data_type: 'water_depth_cm',
      value: 20,
      unit: 'cm',
    }),
  });
  assert.equal(offlineIngestRes.status, 409);

  // Confirm 0 ProblemReports -> 0 AIAnalysisRecords even after sensor seeding
  const aiAnalysesRes = await fetch(`${srv.baseUrl}/api/ai/analyses`, {
    headers: jsonHeaders(adminCookie),
  });
  assert.equal(aiAnalysesRes.status, 200);
  const aiAnalysesJson = (await aiAnalysesRes.json()) as { analyses: unknown[] };
  assert.equal(aiAnalysesJson.analyses.length, 0);

  // 8. Check Admin Dashboard Overview KPIs match real SQLite + Governance counts
  const adminDashRes = await fetch(`${srv.baseUrl}/api/dashboard/overview`, {
    headers: jsonHeaders(adminCookie),
  });
  assert.equal(adminDashRes.status, 200);
  const adminDash = (await adminDashRes.json()) as {
    overview: {
      kpis: Array<{ key: string; value: number; total?: number; secondary_value?: number }>;
    };
  };
  const regUsersKpi = adminDash.overview.kpis.find((k) => k.key === 'registered_users');
  assert.equal(regUsersKpi?.value, 4); // 6 total minus 1 pending minus 1 suspended = 4 active
  assert.equal(regUsersKpi?.total, 6);

  const iotNodesKpi = adminDash.overview.kpis.find((k) => k.key === 'iot_nodes_online');
  assert.equal(iotNodesKpi?.value, 3); // 3 simulated online + 1 physical offline
  assert.equal(iotNodesKpi?.total, 4);
  assert.equal(iotNodesKpi?.secondary_value, 3);

  const auditKpi = adminDash.overview.kpis.find((k) => k.key === 'audit_history_records');
  assert.equal(auditKpi?.value, 0); // 0 report_history
  assert.ok((auditKpi?.secondary_value ?? 0) >= 10); // governance audit logs present

  // 9. Snapshot audit log count, trigger failed admin ops, confirm ZERO audit pollution
  const auditBeforeRes = await fetch(`${srv.baseUrl}/api/admin/audit-history`, {
    headers: jsonHeaders(adminCookie),
  });
  assert.equal(auditBeforeRes.status, 200);
  const auditBefore = (await auditBeforeRes.json()) as {
    entries: unknown[];
    governance_entries: Array<{
      audit_id: string;
      action_type: string;
      target_entity_id: string;
      correlation_id: string | null;
      summary: string;
    }>;
    summary: {
      total_history_records: number;
      total_governance_records: number;
      active_users_count: number;
      suspended_users_count: number;
      pending_users_count: number;
    };
  };
  const baselineGovCount = auditBefore.summary.total_governance_records;

  const actionsFound = new Set(auditBefore.governance_entries.map((e) => e.action_type));
  for (const expectedAction of [
    'ADMIN_BOOTSTRAPPED',
    'USER_CREATED',
    'USER_ROLE_CHANGED',
    'USER_STATUS_CHANGED',
    'SIMULATED_SENSORS_SEEDED',
    'SENSOR_REGISTERED',
    'SENSOR_STATUS_UPDATED',
  ]) {
    assert.ok(actionsFound.has(expectedAction), `Missing governance action ${expectedAction}`);
  }
  assert.ok(
    auditBefore.governance_entries.some((e) => e.correlation_id === 'req-bootstrap-001'),
    'Expected correlation ID req-bootstrap-001 on bootstrap audit record'
  );

  // Failed operations must NOT write governance audit records
  const failCreateRes = await fetch(`${srv.baseUrl}/api/admin/users`, {
    method: 'POST',
    headers: jsonHeaders(adminCookie),
    body: JSON.stringify({
      full_name: 'X',
      email: 'bad-email',
      phone: '123',
      password: 'short',
      role: 'citizen',
      account_status: 'active',
    }),
  });
  assert.equal(failCreateRes.status, 400);

  const failSelfUpdate = await fetch(`${srv.baseUrl}/api/admin/users/${admin1Id}`, {
    method: 'PATCH',
    headers: jsonHeaders(adminCookie),
    body: JSON.stringify({ role: 'citizen' }),
  });
  assert.equal(failSelfUpdate.status, 403);

  const auditAfterFailRes = await fetch(`${srv.baseUrl}/api/admin/audit-history?source=governance`, {
    headers: jsonHeaders(adminCookie),
  });
  assert.equal(auditAfterFailRes.status, 200);
  const auditAfterFail = (await auditAfterFailRes.json()) as typeof auditBefore;
  assert.equal(auditAfterFail.entries.length, 0);
  assert.equal(auditAfterFail.summary.total_governance_records, baselineGovCount);

  // 10. Submit 1 report -> verify report_history + zero secret leakage across API & file log
  const reportForm = new FormData();
  reportForm.append('title', 'Gulshan Avenue storm drain blockage');
  reportForm.append('description', 'Blocked storm inlet causing kerbside pooling.');
  reportForm.append('category_id', 'cat_waterlogging');
  reportForm.append('latitude', '23.78');
  reportForm.append('longitude', '90.41');
  reportForm.append('address', 'Gulshan Avenue Sector 2');
  reportForm.append('area_name', 'Gulshan, Dhaka');
  const submitReportRes = await fetch(`${srv.baseUrl}/api/reports`, {
    method: 'POST',
    headers: { Cookie: adminCookie, 'X-Requested-With': 'PothSheba-SPA' },
    body: reportForm,
  });
  assert.equal(submitReportRes.status, 201);

  const auditFinalRes = await fetch(`${srv.baseUrl}/api/admin/audit-history`, {
    headers: jsonHeaders(adminCookie),
  });
  assert.equal(auditFinalRes.status, 200);
  const auditFinalText = await auditFinalRes.text();
  const auditFinalJson = JSON.parse(auditFinalText) as typeof auditBefore;
  assert.equal(auditFinalJson.summary.total_history_records, 1);

  const checkDb = createDatabaseConnection(srv.dbPath);
  const govRows = await checkDb.all<Record<string, unknown>>(
    `SELECT * FROM governance_audit_logs`
  );
  await checkDb.close();
  assert.ok(govRows.length >= 1, 'Expected governance_audit_logs rows persisted in DB');
  const rawLogFileContent = JSON.stringify(govRows);

  for (const forbidden of [
    adminPassword,
    'StakeholderPass!2026',
    'password_hash',
    'scrypt$',
    'pothsheba_sid',
    'pothsheba_phase12_super_secret_key_987654321',
    'admin1@pothsheba.bd',
    'alpha.mun@pothsheba.bd',
  ]) {
    assert.equal(auditFinalText.includes(forbidden), false, `API leaked secret/PII: ${forbidden}`);
    assert.equal(rawLogFileContent.includes(forbidden), false, `Audit table leaked secret/PII: ${forbidden}`);
  }
});

test('Phase 12 SRS Matrix Accuracy, Bilingual Parity, and Authenticated Module Count (10/10)', () => {
  // 1. SRS_REQUIREMENTS must use accurate statuses (no stale planned_phase_* / shell_ready)
  assert.equal(SRS_REQUIREMENTS.length, 28);
  const validStatuses = new Set(['implemented', 'partially_implemented', 'planned', 'not_verified']);
  for (const req of SRS_REQUIREMENTS) {
    assert.ok(validStatuses.has(req.foundationStatus), `Stale/invalid status on ${req.id}: ${req.foundationStatus}`);
    assert.ok(req.moduleAndEndpoints.trim().length > 0, `Missing endpoints metadata on ${req.id}`);
    assert.ok(req.dbEntities.length > 0, `Missing DB entities metadata on ${req.id}`);
    assert.ok(req.testEvidence.trim().length > 0, `Missing test evidence metadata on ${req.id}`);
    assert.ok(req.implementationNotes.bn.trim().length > 0, `Missing bn notes on ${req.id}`);
    assert.ok(req.implementationNotes.en.trim().length > 0, `Missing en notes on ${req.id}`);
  }

  // Known partial items should be transparently marked partially_implemented
  const partialIds = SRS_REQUIREMENTS.filter((r) => r.foundationStatus === 'partially_implemented').map(
    (r) => r.id
  );
  assert.deepEqual(partialIds.sort(), ['FR11', 'FR15', 'FR19', 'FR22']);

  // 2. Administrator accessible module count equals authenticated module pool (10/10)
  const authenticatedPoolCount = NAV_ITEMS.filter((item) => item.id !== 'auth_portal').length;
  assert.equal(authenticatedPoolCount, 10);
  assert.equal(getAccessibleNavItems('administrator').length, authenticatedPoolCount);

  // 3. Full key parity between Bangla and English dictionaries
  const bnPaths = collectKeyPaths(TRANSLATIONS.bn);
  const enPaths = collectKeyPaths(TRANSLATIONS.en);
  assert.deepEqual(bnPaths, enPaths);

  // 4. User-facing active UI dictionaries must be free of academic/SRS/internal DB entity jargon
  const publicSections = [
    'brand',
    'header',
    'navSections',
    'overview',
    'auth',
    'admin',
    'reportForm',
    'tracking',
    'iotAi',
    'smartMap',
    'monitoringAlerts',
    'authorityReview',
    'maintenanceQueue',
    'analyticsPage',
    'footer',
  ] as const;

  const forbiddenPatterns = [/\bFR([1-9]|1[0-9]|2[0-8])\b/, /\bSRS\b/i, /Capstone/i, /SE231/i, /ReportHistory/];

  const scanStrings = (node: unknown, pathLabel: string) => {
    if (typeof node === 'string') {
      for (const rx of forbiddenPatterns) {
        assert.equal(rx.test(node), false, `Academic/SRS term leaked into UI copy at ${pathLabel}: "${node}"`);
      }
      return;
    }
    if (node && typeof node === 'object') {
      for (const [key, val] of Object.entries(node as Record<string, unknown>)) {
        scanStrings(val, `${pathLabel}.${key}`);
      }
    }
  };

  for (const lang of ['bn', 'en'] as const) {
    for (const section of publicSections) {
      scanStrings(TRANSLATIONS[lang][section], `${lang}.${section}`);
    }
  }
});
