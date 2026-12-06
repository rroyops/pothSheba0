import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApiApp } from '../../server.ts';
import {
  classifyHazardSensorLevel,
  classifyWaterloggingLevel,
  normalizeDateFilterBound,
  thresholdLevelToSeverity,
} from '../../shared/monitoring.ts';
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

async function startIsolatedPhase6Server() {
  const dataRoot = path.join(process.cwd(), 'data');
  fs.mkdirSync(dataRoot, { recursive: true });
  const tempDir = fs.mkdtempSync(path.join(dataRoot, 'test-phase6-'));
  const uploadsDir = path.join(tempDir, 'uploads');

  const prevDbPath = process.env.DATABASE_PATH;
  const prevUploadsDir = process.env.UPLOADS_DIR;
  const prevSecret = process.env.SESSION_SECRET;
  const prevGemini = process.env.GEMINI_API_KEY;

  process.env.DATABASE_PATH = path.join(tempDir, 'phase6-test.sqlite');
  process.env.UPLOADS_DIR = uploadsDir;
  process.env.SESSION_SECRET = 'pothsheba_phase6_test_secret_0123456789';
  delete process.env.GEMINI_API_KEY;

  closeDatabase();
  const db = createDatabaseConnection(process.env.DATABASE_PATH);
  runMigrations(db);
  db.close();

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
    dbPath: process.env.DATABASE_PATH,
    cleanup: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      closeDatabase();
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

test('SRS waterlogging and hazard threshold classifiers are deterministic', () => {
  assert.equal(classifyWaterloggingLevel(10), 'normal');
  assert.equal(classifyWaterloggingLevel(15), 'elevated');
  assert.equal(classifyWaterloggingLevel(29.9), 'elevated');
  assert.equal(classifyWaterloggingLevel(30), 'critical');

  assert.equal(classifyHazardSensorLevel('road_vibration', 5.2), 'normal');
  assert.equal(classifyHazardSensorLevel('road_vibration', 7.5), 'elevated');
  assert.equal(classifyHazardSensorLevel('road_vibration', 12.1), 'critical');

  assert.equal(classifyHazardSensorLevel('traffic_density', 40), 'normal');
  assert.equal(classifyHazardSensorLevel('traffic_density', 55), 'elevated');
  assert.equal(classifyHazardSensorLevel('traffic_density', 80), 'critical');

  assert.equal(classifyHazardSensorLevel('visibility', 420), 'normal');
  assert.equal(classifyHazardSensorLevel('visibility', 240), 'elevated');
  assert.equal(classifyHazardSensorLevel('visibility', 120), 'critical');

  assert.equal(thresholdLevelToSeverity('critical'), 'critical');
  assert.equal(thresholdLevelToSeverity('elevated'), 'high');
  assert.equal(thresholdLevelToSeverity('normal'), 'low');

  assert.equal(normalizeDateFilterBound('2026-05-01', 'start'), '2026-05-01T00:00:00.000Z');
  assert.equal(normalizeDateFilterBound('2026-05-01', 'end'), '2026-05-01T23:59:59.999Z');
  assert.equal(normalizeDateFilterBound('bad-date', 'start'), null);
});

test('Phase 6 Smart Map (FR20-FR21), Waterlogging & Hazards (FR18-FR19), and Alert Management (FR22)', async (t) => {
  const srv = await startIsolatedPhase6Server();
  t.after(async () => {
    await srv.cleanup();
  });

  // 1. Bootstrap Administrator
  const adminRes = await fetch(`${srv.baseUrl}/api/auth/bootstrap-admin`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({
      full_name: 'Phase6 Admin',
      email: 'admin.p6@pothsheba.bd',
      phone: '+8801711000601',
      password: 'Password123!',
    }),
  });
  assert.equal(adminRes.status, 201);
  const adminCookie = extractCookieValue(adminRes);

  // 2. Provision Traffic & Safety, IoT/Data Team, Municipal Authority
  const createStaff = async (
    fullName: string,
    email: string,
    phone: string,
    role: string
  ): Promise<{ userId: string; cookie: string }> => {
    const createRes = await fetch(`${srv.baseUrl}/api/admin/users`, {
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
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as { user: { user_id: string } };

    const loginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ email, password: 'Password123!' }),
    });
    assert.equal(loginRes.status, 200);
    return { userId: created.user.user_id, cookie: extractCookieValue(loginRes) };
  };

  const trafficUser = await createStaff(
    'Traffic Officer',
    'traffic.p6@pothsheba.bd',
    '+8801711000602',
    'traffic_safety'
  );
  const iotUser = await createStaff(
    'IoT Operator',
    'iot.p6@pothsheba.bd',
    '+8801711000603',
    'iot_data_team'
  );

  // 3. Citizen signs up and submits a waterlogging report + a pothole report
  const citizenSignup = await fetch(`${srv.baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({
      full_name: 'Private Citizen Name',
      email: 'citizen.secret@example.com',
      phone: '+8801711999888',
      password: 'Password123!',
    }),
  });
  assert.equal(citizenSignup.status, 201);
  const citizenCookie = extractCookieValue(citizenSignup);
  const citizenData = (await citizenSignup.json()) as { user: { user_id: string } };

  const submitReport = async (payload: Record<string, string | number>) => {
    const fd = new FormData();
    Object.entries(payload).forEach(([k, v]) => fd.append(k, String(v)));
    const res = await fetch(`${srv.baseUrl}/api/reports`, {
      method: 'POST',
      headers: {
        'X-Requested-With': 'PothSheba-SPA',
        Cookie: citizenCookie,
      },
      body: fd,
    });
    assert.equal(res.status, 201);
    const body = (await res.json()) as { report: { report_id: string; location: { location_id: string } } };
    return body.report;
  };

  const waterReport = await submitReport({
    title: 'Knee-deep waterlogging blocking Mirpur-10 drainage',
    description: 'Heavy water stagnation near Mirpur-10 roundabout blocking two lanes.',
    category_id: 'cat_waterlogging',
    latitude: 23.8069,
    longitude: 90.3687,
    address: 'Begum Rokeya Sarani, Mirpur-10',
    area_name: 'Mirpur-10, Dhaka',
  });

  const potholeReport = await submitReport({
    title: 'Large pothole near Dhanmondi 27 intersection',
    description: 'Deep asphalt crater slowing morning commuter traffic.',
    category_id: 'cat_pothole',
    latitude: 23.7512,
    longitude: 90.3775,
    address: 'Mirpur Road, Dhanmondi 27',
    area_name: 'Dhanmondi, Dhaka',
  });

  // 4. Verify auto-generated alerts for Admin & Traffic & Safety, and NONE for Citizen
  const citizenAlertsRes = await fetch(`${srv.baseUrl}/api/alerts`, {
    headers: { Cookie: citizenCookie },
  });
  assert.equal(citizenAlertsRes.status, 200);
  const citizenAlerts = (await citizenAlertsRes.json()) as {
    alerts: unknown[];
    unreadCount: number;
    isAlertRecipientRole: boolean;
  };
  assert.equal(citizenAlerts.isAlertRecipientRole, false);
  assert.equal(citizenAlerts.alerts.length, 0);

  const trafficAlertsRes = await fetch(`${srv.baseUrl}/api/alerts`, {
    headers: { Cookie: trafficUser.cookie },
  });
  assert.equal(trafficAlertsRes.status, 200);
  const trafficAlerts = (await trafficAlertsRes.json()) as {
    alerts: Array<{
      alert_id: string;
      report_id: string;
      alert_type: string;
      is_read: boolean;
    }>;
    unreadCount: number;
    isAlertRecipientRole: boolean;
  };
  assert.equal(trafficAlerts.isAlertRecipientRole, true);
  // Waterlogging report triggers new_issue + waterlogging_warning; Pothole triggers new_issue => 3 alerts
  assert.equal(trafficAlerts.alerts.length, 3);
  assert.equal(trafficAlerts.unreadCount, 3);

  // 5. Cross-user ownership enforcement: Admin CANNOT mark Traffic Officer's alert as read
  const trafficAlertId = trafficAlerts.alerts[0].alert_id;
  const crossMarkRes = await fetch(`${srv.baseUrl}/api/alerts/${trafficAlertId}/read`, {
    method: 'PATCH',
    headers: jsonHeaders(adminCookie),
    body: JSON.stringify({ is_read: true }),
  });
  assert.equal(crossMarkRes.status, 403);

  // Traffic Officer CAN mark their own alert read, then unread, then mark all read
  const ownMarkRes = await fetch(`${srv.baseUrl}/api/alerts/${trafficAlertId}/read`, {
    method: 'PATCH',
    headers: jsonHeaders(trafficUser.cookie),
    body: JSON.stringify({ is_read: true }),
  });
  assert.equal(ownMarkRes.status, 200);
  const ownMarked = (await ownMarkRes.json()) as { alert: { is_read: boolean }; unreadCount: number };
  assert.equal(ownMarked.alert.is_read, true);
  assert.equal(ownMarked.unreadCount, 2);

  // 6. Seed simulated IoT sensors, ingest elevated water_depth linked to waterReport, & trigger AI triage
  const seedRes = await fetch(`${srv.baseUrl}/api/iot/sensors/seed-simulated`, {
    method: 'POST',
    headers: jsonHeaders(iotUser.cookie),
    body: JSON.stringify({}),
  });
  assert.equal(seedRes.status, 201);

  const ingestWaterRes = await fetch(`${srv.baseUrl}/api/iot/ingest`, {
    method: 'POST',
    headers: jsonHeaders(iotUser.cookie),
    body: JSON.stringify({
      sensor_id: 'SIM-DHK-WL-01',
      report_id: waterReport.report_id,
      data_type: 'water_depth_cm',
      value: 34.5,
      unit: 'cm',
    }),
  });
  assert.equal(ingestWaterRes.status, 201);

  const analyzeRes = await fetch(`${srv.baseUrl}/api/ai/analyze`, {
    method: 'POST',
    headers: jsonHeaders(iotUser.cookie),
    body: JSON.stringify({ report_id: waterReport.report_id }),
  });
  assert.equal(analyzeRes.status, 201);
  const analyzeBody = (await analyzeRes.json()) as {
    analysis: { severity_level: string; priority_score: number };
  };
  assert.ok(
    analyzeBody.analysis.severity_level === 'high' ||
      analyzeBody.analysis.severity_level === 'critical'
  );

  // High-priority alert should now be present AND deduplicated even if evaluate is called repeatedly
  const eval1 = await fetch(`${srv.baseUrl}/api/alerts/evaluate`, {
    method: 'POST',
    headers: jsonHeaders(adminCookie),
    body: JSON.stringify({ report_id: waterReport.report_id }),
  });
  assert.equal(eval1.status, 200);
  const eval1Body = (await eval1.json()) as { createdCount: number };
  assert.equal(eval1Body.createdCount, 0);

  // Mark all read for Traffic Officer
  const markAllRes = await fetch(`${srv.baseUrl}/api/alerts/read-all`, {
    method: 'POST',
    headers: jsonHeaders(trafficUser.cookie),
    body: JSON.stringify({}),
  });
  assert.equal(markAllRes.status, 200);
  const markAllBody = (await markAllRes.json()) as { unreadCount: number };
  assert.equal(markAllBody.unreadCount, 0);

  // 7. Insert a legacy DB report with outside-Bangladesh coordinates to verify Smart Map never fabricates pins
  const directDb = createDatabaseConnection(srv.dbPath);
  directDb
    .prepare(
      `INSERT INTO location_data (location_id, latitude, longitude, address, area_name)
       VALUES ('loc_bad_coord', 51.5074, -0.1278, 'Invalid External Test Road', 'Outside BD')`
    )
    .run();
  directDb
    .prepare(
      `INSERT INTO problem_reports (report_id, user_id, category_id, location_id, title, description, current_status, submitted_at)
       VALUES ('PS-2026-BADCRD', ?, 'cat_hazard', 'loc_bad_coord', 'Unmapped Out-Of-Bounds Report', 'Coordinates outside Bangladesh bounds must not appear on map.', 'submitted', '2025-01-15T10:00:00.000Z')`
    )
    .run(citizenData.user.user_id);
  directDb.close();

  // Public Smart Map endpoint check (FR20 & FR21 + PII safety)
  const mapRes = await fetch(`${srv.baseUrl}/api/map/reports`);
  assert.equal(mapRes.status, 200);
  const mapJsonText = await mapRes.text();
  // Verify NO reporter PII leaked on public map endpoint
  assert.equal(mapJsonText.includes('citizen.secret@example.com'), false);
  assert.equal(mapJsonText.includes('+8801711999888'), false);
  assert.equal(mapJsonText.includes('Private Citizen Name'), false);

  const mapBody = JSON.parse(mapJsonText) as {
    mappedReports: Array<{ report_id: string }>;
    unmappedReports: Array<{ report_id: string; coordinate_issue: string }>;
    summary: { mappedCount: number; unmappedCount: number };
  };
  assert.equal(mapBody.summary.mappedCount, 2);
  assert.equal(mapBody.summary.unmappedCount, 1);
  assert.equal(mapBody.unmappedReports[0].report_id, 'PS-2026-BADCRD');
  assert.equal(mapBody.unmappedReports[0].coordinate_issue, 'outside_bangladesh_bounds');

  // Filter Smart Map by severity + category + date range
  const filteredWaterRes = await fetch(
    `${srv.baseUrl}/api/map/reports?category_id=cat_waterlogging&date_from=2026-01-01`
  );
  assert.equal(filteredWaterRes.status, 200);
  const filteredWater = (await filteredWaterRes.json()) as {
    mappedReports: Array<{ report_id: string; latest_analysis: { severity_level: string } | null }>;
  };
  assert.equal(filteredWater.mappedReports.length, 1);
  assert.equal(filteredWater.mappedReports[0].report_id, waterReport.report_id);
  assert.ok(filteredWater.mappedReports[0].latest_analysis);

  const oldDateRes = await fetch(`${srv.baseUrl}/api/map/reports?date_to=2025-12-31`);
  assert.equal(oldDateRes.status, 200);
  const oldDateBody = (await oldDateRes.json()) as {
    mappedReports: unknown[];
    unmappedReports: Array<{ report_id: string }>;
  };
  assert.equal(oldDateBody.mappedReports.length, 0);
  assert.equal(oldDateBody.unmappedReports[0].report_id, 'PS-2026-BADCRD');

  // 8. Monitoring endpoints: RBAC + Waterlogging (FR18) + Hazards (FR19)
  const unauthWater = await fetch(`${srv.baseUrl}/api/monitoring/waterlogging`);
  assert.equal(unauthWater.status, 401);

  const iotForbiddenWater = await fetch(`${srv.baseUrl}/api/monitoring/waterlogging`, {
    headers: { Cookie: iotUser.cookie },
  });
  assert.equal(iotForbiddenWater.status, 403);

  const trafficWaterRes = await fetch(`${srv.baseUrl}/api/monitoring/waterlogging`, {
    headers: { Cookie: trafficUser.cookie },
  });
  assert.equal(trafficWaterRes.status, 200);
  const trafficWater = (await trafficWaterRes.json()) as {
    reports: Array<{ report_id: string }>;
    sensors: Array<{
      sensor_id: string;
      is_simulated: boolean;
      last_reading: { value: number; threshold_level: string } | null;
    }>;
    summary: { criticalSensors: number };
  };
  assert.equal(trafficWater.reports.length, 1);
  assert.equal(trafficWater.sensors[0].sensor_id, 'SIM-DHK-WL-01');
  assert.equal(trafficWater.sensors[0].is_simulated, true);
  assert.equal(trafficWater.sensors[0].last_reading?.threshold_level, 'critical');
  assert.equal(trafficWater.summary.criticalSensors, 1);

  const hazardRes = await fetch(
    `${srv.baseUrl}/api/monitoring/hazards?category_id=cat_pothole`,
    { headers: { Cookie: trafficUser.cookie } }
  );
  assert.equal(hazardRes.status, 200);
  const hazardBody = (await hazardRes.json()) as {
    reports: Array<{ report_id: string; is_inferred: boolean }>;
    sensors: Array<{ sensor_type: string; is_simulated: boolean }>;
  };
  assert.equal(hazardBody.reports.length, 1);
  assert.equal(hazardBody.reports[0].report_id, potholeReport.report_id);
  assert.equal(hazardBody.reports[0].is_inferred, true);
  assert.ok(hazardBody.sensors.some((s) => s.sensor_type === 'road_vibration' && s.is_simulated));
});
