import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApiApp } from '../../server.ts';
import { closeDatabase, createDatabaseConnection } from '../db/connection.ts';
import { runMigrations } from '../db/migrate.ts';

function extractCookieValue(res: Response, name = 'pothsheba_sid'): string {
  const setCookie = res.headers.get('set-cookie');
  assert.ok(setCookie, `Expected Set-Cookie header for ${name}`);
  return setCookie.split(';')[0];
}

function jsonHeaders(cookie?: string) {
  return {
    'Content-Type': 'application/json',
    'X-Requested-With': 'PothSheba-SPA',
    ...(cookie ? { Cookie: cookie } : {}),
  };
}

async function startIsolatedFr7Server() {
  const dataRoot = path.join(process.cwd(), 'data');
  fs.mkdirSync(dataRoot, { recursive: true });
  const tempDir = fs.mkdtempSync(path.join(dataRoot, 'test-fr7-'));
  const uploadsDir = path.join(tempDir, 'uploads');

  const prevDbPath = process.env.DATABASE_PATH;
  const prevUploadsDir = process.env.UPLOADS_DIR;
  const prevSecret = process.env.SESSION_SECRET;
  const prevGemini = process.env.GEMINI_API_KEY;

  process.env.DATABASE_PATH = path.join(tempDir, 'fr7-test.sqlite');
  process.env.UPLOADS_DIR = uploadsDir;
  process.env.SESSION_SECRET = 'pothsheba_fr7_test_secret_0123456789';
  delete process.env.GEMINI_API_KEY;

  await closeDatabase();
  const db = createDatabaseConnection(process.env.DATABASE_PATH);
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

interface DashboardResponse {
  overview: {
    role: string;
    scope: string;
    queue_type: 'reports' | 'assignments' | 'sensors';
    has_simulated_telemetry: boolean;
    kpis: Array<{
      key: string;
      value: number;
      total?: number;
      secondary_value?: number;
      fr_ref: string;
    }>;
    items: Array<Record<string, unknown>>;
  };
}

function getKpi(res: DashboardResponse, key: string) {
  const found = res.overview.kpis.find((k) => k.key === key);
  assert.ok(found, `Expected KPI '${key}' for role ${res.overview.role}`);
  return found;
}

function assertNoPiiInDashboardPayload(payload: unknown, sensitiveStrings: string[]) {
  const serialized = JSON.stringify(payload);
  for (const secret of sensitiveStrings) {
    assert.equal(
      serialized.includes(secret),
      false,
      `Dashboard response leaked sensitive string '${secret}'`
    );
  }
  assert.equal(serialized.includes('password_hash'), false);
  assert.equal(serialized.includes('"email"'), false);
  assert.equal(serialized.includes('"phone"'), false);
}

test('FR7 Role-Based Dashboard: enforces auth, empty DB zero states, 6-role scoping, isolation, and zero PII exposure', async (t) => {
  const srv = await startIsolatedFr7Server();
  t.after(async () => {
    await srv.cleanup();
  });

  // 1. Unauthenticated access to /api/dashboard/overview must be rejected (401)
  const unauthRes = await fetch(`${srv.baseUrl}/api/dashboard/overview`);
  assert.equal(unauthRes.status, 401);

  // 2. Provision accounts for all 6 SRS roles (plus second Citizen and second Maintenance Team for isolation tests)
  const adminRes = await fetch(`${srv.baseUrl}/api/auth/bootstrap-admin`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({
      full_name: 'FR7 Admin',
      email: 'admin.fr7@pothsheba.bd',
      phone: '+8801715000101',
      password: 'Password123!',
    }),
  });
  assert.equal(adminRes.status, 201);
  const adminCookie = extractCookieValue(adminRes);

  const createStakeholder = async (
    fullName: string,
    email: string,
    phone: string,
    role: string
  ) => {
    const res = await fetch(`${srv.baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: jsonHeaders(adminCookie),
      body: JSON.stringify({
        full_name: fullName,
        email,
        phone,
        password: 'Password123!',
        role,
        account_status: 'active',
      }),
    });
    assert.equal(res.status, 201);
    const body = (await res.json()) as { user: { user_id: string } };
    const loginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ email, password: 'Password123!' }),
    });
    assert.equal(loginRes.status, 200);
    return {
      userId: body.user.user_id,
      cookie: extractCookieValue(loginRes),
    };
  };

  const municipal = await createStakeholder(
    'Municipal Officer',
    'municipal.fr7@pothsheba.bd',
    '+8801715000102',
    'municipal_authority'
  );
  const maintA = await createStakeholder(
    'Maintenance Crew A',
    'maint.a.fr7@pothsheba.bd',
    '+8801715000103',
    'maintenance_team'
  );
  const maintB = await createStakeholder(
    'Maintenance Crew B',
    'maint.b.fr7@pothsheba.bd',
    '+8801715000104',
    'maintenance_team'
  );
  const traffic = await createStakeholder(
    'Traffic Safety Lead',
    'traffic.fr7@pothsheba.bd',
    '+8801715000105',
    'traffic_safety'
  );
  const iotUser = await createStakeholder(
    'IoT Data Engineer',
    'iot.fr7@pothsheba.bd',
    '+8801715000106',
    'iot_data_team'
  );

  const signupCitizen = async (fullName: string, email: string, phone: string) => {
    const res = await fetch(`${srv.baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({
        full_name: fullName,
        email,
        phone,
        password: 'Password123!',
      }),
    });
    assert.equal(res.status, 201);
    return extractCookieValue(res);
  };

  const citizen1Cookie = await signupCitizen(
    'Citizen One',
    'citizen1.fr7@pothsheba.bd',
    '+8801715000107'
  );
  const citizen2Cookie = await signupCitizen(
    'Citizen Two',
    'citizen2.fr7@pothsheba.bd',
    '+8801715000108'
  );

  const sensitivePii = [
    'admin.fr7@pothsheba.bd',
    'municipal.fr7@pothsheba.bd',
    'maint.a.fr7@pothsheba.bd',
    'maint.b.fr7@pothsheba.bd',
    'traffic.fr7@pothsheba.bd',
    'iot.fr7@pothsheba.bd',
    'citizen1.fr7@pothsheba.bd',
    'citizen2.fr7@pothsheba.bd',
    '+8801715000101',
    '+8801715000107',
    '+8801715000108',
  ];

  const fetchOverview = async (cookie: string): Promise<DashboardResponse> => {
    const res = await fetch(`${srv.baseUrl}/api/dashboard/overview`, {
      headers: jsonHeaders(cookie),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as DashboardResponse;
    assertNoPiiInDashboardPayload(body, sensitivePii);
    return body;
  };

  // 3. Verify empty database behavior across all 6 roles (honest 0 values, empty items)
  const emptyCitizen = await fetchOverview(citizen1Cookie);
  assert.equal(emptyCitizen.overview.scope, 'citizen_own_reports');
  assert.equal(getKpi(emptyCitizen, 'my_total_reports').value, 0);
  assert.equal(getKpi(emptyCitizen, 'my_resolved_reports').value, 0);
  assert.equal(emptyCitizen.overview.items.length, 0);

  const emptyMunicipal = await fetchOverview(municipal.cookie);
  assert.equal(emptyMunicipal.overview.scope, 'municipal_operations');
  assert.equal(getKpi(emptyMunicipal, 'total_reports').value, 0);
  assert.equal(getKpi(emptyMunicipal, 'active_maintenance').value, 0);
  assert.equal(emptyMunicipal.overview.items.length, 0);

  const emptyMaint = await fetchOverview(maintA.cookie);
  assert.equal(emptyMaint.overview.scope, 'maintenance_assigned_tasks');
  assert.equal(emptyMaint.overview.queue_type, 'assignments');
  assert.equal(getKpi(emptyMaint, 'assigned_tasks').value, 0);
  assert.equal(emptyMaint.overview.items.length, 0);

  const emptyTraffic = await fetchOverview(traffic.cookie);
  assert.equal(emptyTraffic.overview.scope, 'traffic_safety_monitoring');
  assert.equal(getKpi(emptyTraffic, 'waterlogging_reports').value, 0);
  assert.equal(getKpi(emptyTraffic, 'iot_nodes_online').value, 0);
  assert.equal(getKpi(emptyTraffic, 'iot_nodes_online').total, 0);
  assert.equal(emptyTraffic.overview.items.length, 0);

  const emptyAdmin = await fetchOverview(adminCookie);
  assert.equal(emptyAdmin.overview.scope, 'admin_system_overview');
  assert.equal(getKpi(emptyAdmin, 'total_reports').value, 0);
  assert.equal(getKpi(emptyAdmin, 'registered_users').value, 8);
  assert.equal(getKpi(emptyAdmin, 'registered_users').total, 8);
  assert.equal(getKpi(emptyAdmin, 'audit_history_records').value, 0);
  assert.equal(emptyAdmin.overview.items.length, 0);

  const emptyIot = await fetchOverview(iotUser.cookie);
  assert.equal(emptyIot.overview.scope, 'iot_telemetry_registry');
  assert.equal(emptyIot.overview.queue_type, 'sensors');
  assert.equal(getKpi(emptyIot, 'registered_sensors').value, 0);
  assert.equal(getKpi(emptyIot, 'ingested_readings').value, 0);
  assert.equal(emptyIot.overview.items.length, 0);

  // 4. Populate real records in SQLite via HTTP APIs
  const submitReport = async (cookie: string, payload: Record<string, string>) => {
    const form = new FormData();
    for (const [k, v] of Object.entries(payload)) form.append(k, v);
    const res = await fetch(`${srv.baseUrl}/api/reports`, {
      method: 'POST',
      headers: { Cookie: cookie, 'X-Requested-With': 'PothSheba-SPA' },
      body: form,
    });
    assert.equal(res.status, 201);
    const body = (await res.json()) as { report: { report_id: string } };
    return body.report.report_id;
  };

  // Citizen 1 submits 2 reports: r1 (waterlogging -> assigned to Maint A -> resolved), r2 (pothole -> submitted)
  const r1Id = await submitReport(citizen1Cookie, {
    title: 'Mirpur waterlogging at Section 10',
    description: 'Storm drain overflowing across northbound lane.',
    category_id: 'cat_waterlogging',
    latitude: '23.8069',
    longitude: '90.3687',
    address: 'Begum Rokeya Sarani, Mirpur 10',
    area_name: 'Mirpur, Dhaka',
  });
  const r2Id = await submitReport(citizen1Cookie, {
    title: 'Dhanmondi asphalt pothole near Road 27',
    description: 'Deep pothole near bus stop causing slow traffic.',
    category_id: 'cat_pothole',
    latitude: '23.7549',
    longitude: '90.3764',
    address: 'Satmasjid Road, Dhanmondi 27',
    area_name: 'Dhanmondi, Dhaka',
  });

  // Citizen 2 submits 1 report: r3 (hazard -> assigned to Maint B -> pending)
  const r3Id = await submitReport(citizen2Cookie, {
    title: 'Uncovered manhole hazard in Agrabad',
    description: 'Missing storm grate poses severe hazard to commuters.',
    category_id: 'cat_hazard',
    latitude: '22.3237',
    longitude: '91.8123',
    address: 'Sheikh Mujib Road, Agrabad',
    area_name: 'Agrabad, Chattogram',
  });

  // Assign r1 to Maint A and complete + verify resolved
  const assignA = await fetch(`${srv.baseUrl}/api/maintenance/assignments`, {
    method: 'POST',
    headers: jsonHeaders(municipal.cookie),
    body: JSON.stringify({
      report_id: r1Id,
      assigned_to: maintA.userId,
      due_date: '2026-12-30',
    }),
  });
  assert.equal(assignA.status, 201);
  const a1Id = ((await assignA.json()) as { assignment: { assignment_id: string } }).assignment
    .assignment_id;

  for (const updateType of ['inspection', 'progress', 'resolution'] as const) {
    const upd = await fetch(`${srv.baseUrl}/api/maintenance/assignments/${a1Id}/updates`, {
      method: 'POST',
      headers: jsonHeaders(maintA.cookie),
      body: JSON.stringify({
        update_type: updateType,
        remarks: `Field step ${updateType} completed for Mirpur.`,
      }),
    });
    assert.equal(upd.status, 201);
  }
  const verifyR1 = await fetch(`${srv.baseUrl}/api/authority/reports/${r1Id}/verify-resolution`, {
    method: 'POST',
    headers: jsonHeaders(municipal.cookie),
    body: JSON.stringify({
      decision: 'approve_resolved',
      remarks: 'Verified dry surface after repair.',
    }),
  });
  assert.equal(verifyR1.status, 200);

  // Assign r3 to Maint B (stays pending)
  const assignB = await fetch(`${srv.baseUrl}/api/maintenance/assignments`, {
    method: 'POST',
    headers: jsonHeaders(municipal.cookie),
    body: JSON.stringify({
      report_id: r3Id,
      assigned_to: maintB.userId,
      due_date: '2026-12-31',
    }),
  });
  assert.equal(assignB.status, 201);

  // Register 2 IoT sensors (1 simulated online, 1 physical offline), ingest 1 reading, and run 2 AI analyses
  const regS1 = await fetch(`${srv.baseUrl}/api/iot/sensors`, {
    method: 'POST',
    headers: jsonHeaders(iotUser.cookie),
    body: JSON.stringify({
      sensor_id: 'IOT-FR7-WL-01',
      sensor_type: 'water_depth',
      source_type: 'simulated_iot',
      sensor_status: 'online',
      latitude: 23.8069,
      longitude: 90.3687,
      address: 'Mirpur 10 Watchpoint',
      area_name: 'Mirpur, Dhaka',
    }),
  });
  assert.equal(regS1.status, 201);

  const regS2 = await fetch(`${srv.baseUrl}/api/iot/sensors`, {
    method: 'POST',
    headers: jsonHeaders(iotUser.cookie),
    body: JSON.stringify({
      sensor_id: 'IOT-FR7-VB-02',
      sensor_type: 'road_vibration',
      source_type: 'physical_iot',
      sensor_status: 'offline',
      latitude: 22.3237,
      longitude: 91.8123,
      address: 'Agrabad Watchpoint',
      area_name: 'Agrabad, Chattogram',
    }),
  });
  assert.equal(regS2.status, 201);

  const ingestRes = await fetch(`${srv.baseUrl}/api/iot/ingest`, {
    method: 'POST',
    headers: jsonHeaders(iotUser.cookie),
    body: JSON.stringify({
      sensor_id: 'IOT-FR7-WL-01',
      report_id: r1Id,
      source_type: 'simulated_iot',
      data_type: 'water_depth_cm',
      value: 28,
      unit: 'cm',
    }),
  });
  assert.equal(ingestRes.status, 201);

  for (const rid of [r1Id, r3Id]) {
    const aiRes = await fetch(`${srv.baseUrl}/api/ai/analyze`, {
      method: 'POST',
      headers: jsonHeaders(iotUser.cookie),
      body: JSON.stringify({ report_id: rid }),
    });
    assert.equal(aiRes.status, 201);
  }

  // 5. Verify Citizen 1 & Citizen 2 strict isolation
  const c1Dash = await fetchOverview(citizen1Cookie);
  assert.equal(getKpi(c1Dash, 'my_total_reports').value, 2);
  assert.equal(getKpi(c1Dash, 'my_open_reports').value, 1);
  assert.equal(getKpi(c1Dash, 'my_active_reports').value, 0);
  assert.equal(getKpi(c1Dash, 'my_resolved_reports').value, 1);
  const c1ReportIds = c1Dash.overview.items.map((item) => item.report_id);
  assert.deepEqual(c1ReportIds.sort(), [r1Id, r2Id].sort());
  assert.equal(c1ReportIds.includes(r3Id), false);

  const c2Dash = await fetchOverview(citizen2Cookie);
  assert.equal(getKpi(c2Dash, 'my_total_reports').value, 1);
  assert.equal(getKpi(c2Dash, 'my_open_reports').value, 0);
  assert.equal(getKpi(c2Dash, 'my_active_reports').value, 1);
  assert.equal(getKpi(c2Dash, 'my_resolved_reports').value, 0);
  assert.deepEqual(
    c2Dash.overview.items.map((item) => item.report_id),
    [r3Id]
  );

  // 6. Verify Maintenance Team A & B assignment scoping
  const maintADash = await fetchOverview(maintA.cookie);
  assert.equal(maintADash.overview.queue_type, 'assignments');
  assert.equal(getKpi(maintADash, 'assigned_tasks').value, 1);
  assert.equal(getKpi(maintADash, 'pending_inspection').value, 0);
  assert.equal(getKpi(maintADash, 'completed_tasks').value, 1);
  assert.equal(getKpi(maintADash, 'completed_tasks').secondary_value, 1);
  assert.deepEqual(
    maintADash.overview.items.map((item) => item.report_id),
    [r1Id]
  );

  const maintBDash = await fetchOverview(maintB.cookie);
  assert.equal(maintBDash.overview.queue_type, 'assignments');
  assert.equal(getKpi(maintBDash, 'assigned_tasks').value, 1);
  assert.equal(getKpi(maintBDash, 'pending_inspection').value, 1);
  assert.equal(getKpi(maintBDash, 'completed_tasks').value, 0);
  assert.deepEqual(
    maintBDash.overview.items.map((item) => item.report_id),
    [r3Id]
  );

  // 7. Verify Municipal Authority summary
  const municipalDash = await fetchOverview(municipal.cookie);
  assert.equal(municipalDash.overview.queue_type, 'reports');
  assert.equal(getKpi(municipalDash, 'total_reports').value, 3);
  assert.equal(getKpi(municipalDash, 'awaiting_assignment').value, 1);
  assert.equal(getKpi(municipalDash, 'active_maintenance').value, 1);
  assert.equal(getKpi(municipalDash, 'resolved_reports').value, 1);
  assert.equal(municipalDash.overview.items.length, 3);

  // 8. Verify Traffic & Safety Authority monitoring & safety summary
  const trafficDash = await fetchOverview(traffic.cookie);
  assert.equal(trafficDash.overview.queue_type, 'reports');
  assert.equal(trafficDash.overview.has_simulated_telemetry, true);
  assert.equal(getKpi(trafficDash, 'waterlogging_reports').value, 1);
  assert.ok(getKpi(trafficDash, 'hazard_high_risk').value >= 1);
  assert.equal(getKpi(trafficDash, 'iot_nodes_online').value, 1);
  assert.equal(getKpi(trafficDash, 'iot_nodes_online').total, 2);
  assert.ok(getKpi(trafficDash, 'unread_alerts').value >= 1);

  // 9. Verify Administrator system-wide summary
  const adminDash = await fetchOverview(adminCookie);
  assert.equal(adminDash.overview.queue_type, 'reports');
  assert.equal(adminDash.overview.has_simulated_telemetry, true);
  assert.equal(getKpi(adminDash, 'total_reports').value, 3);
  assert.equal(getKpi(adminDash, 'total_reports').secondary_value, 1);
  assert.equal(getKpi(adminDash, 'registered_users').value, 8);
  assert.equal(getKpi(adminDash, 'iot_nodes_online').value, 1);
  assert.equal(getKpi(adminDash, 'iot_nodes_online').total, 2);
  assert.ok(getKpi(adminDash, 'audit_history_records').value >= 7);

  // 10. Verify IoT / Data Team visibility (sensor registry & telemetry only, no citizen report queue)
  const iotDash = await fetchOverview(iotUser.cookie);
  assert.equal(iotDash.overview.queue_type, 'sensors');
  assert.equal(iotDash.overview.has_simulated_telemetry, true);
  assert.equal(getKpi(iotDash, 'registered_sensors').value, 2);
  assert.equal(getKpi(iotDash, 'registered_sensors').secondary_value, 1);
  assert.equal(getKpi(iotDash, 'iot_nodes_online').value, 1);
  assert.equal(getKpi(iotDash, 'iot_nodes_online').total, 2);
  assert.equal(getKpi(iotDash, 'ingested_readings').value, 1);
  assert.equal(getKpi(iotDash, 'ai_analyses').value, 2);
  assert.equal(iotDash.overview.items.length, 2);
  assert.ok(iotDash.overview.items.every((item) => item.kind === 'sensor'));
  const sensor1 = iotDash.overview.items.find((item) => item.sensor_id === 'IOT-FR7-WL-01') as
    | { last_reading?: { value: number; unit: string }; telemetry_origin?: string }
    | undefined;
  assert.ok(sensor1);
  assert.equal(sensor1.telemetry_origin, 'SIMULATED');
  assert.equal(sensor1.last_reading?.value, 28);
  assert.equal(sensor1.last_reading?.unit, 'cm');
});
