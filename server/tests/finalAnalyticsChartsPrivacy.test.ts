import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApiApp } from '../../server.ts';
import { closeDatabase, createDatabaseConnection } from '../db/connection.ts';
import { runMigrations } from '../db/migrate.ts';
import type { AnalyticsSummaryDto } from '../services/analyticsGovernanceService.ts';
import type { SmartMapResponseDto } from '../services/monitoringService.ts';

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

async function startIsolatedServer() {
  const dataRoot = path.join(process.cwd(), 'data');
  fs.mkdirSync(dataRoot, { recursive: true });
  const tempDir = fs.mkdtempSync(path.join(dataRoot, 'test-final-charts-'));
  const dbPath = path.join(tempDir, 'final-charts.sqlite');
  const uploadsDir = path.join(tempDir, 'uploads');

  const prevDbPath = process.env.DATABASE_PATH;
  const prevUploadsDir = process.env.UPLOADS_DIR;
  const prevSecret = process.env.SESSION_SECRET;
  const prevGemini = process.env.GEMINI_API_KEY;

  process.env.DATABASE_PATH = dbPath;
  process.env.UPLOADS_DIR = uploadsDir;
  process.env.SESSION_SECRET = 'pothsheba_final_charts_secret_0123456789';
  delete process.env.GEMINI_API_KEY;

  closeDatabase();
  const db = createDatabaseConnection(dbPath);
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
    dbPath,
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

async function loginAs(baseUrl: string, email: string, password: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Login failed for ${email}`);
  return extractCookieValue(res);
}

test('Final Operational Charts, Role Privacy Scoping, Granularity, Map Area Ranking & Empty DB Handling', async (t) => {
  const srv = await startIsolatedServer();
  t.after(async () => {
    await srv.cleanup();
  });

  const password = 'ChartVerifyPass!2026';

  // 1. Unauthenticated access to /api/dashboard/charts must fail with 401
  const unauthRes = await fetch(`${srv.baseUrl}/api/dashboard/charts`, {
    headers: jsonHeaders(),
  });
  assert.equal(unauthRes.status, 401);

  // 2. Bootstrap Administrator
  const adminBoot = await fetch(`${srv.baseUrl}/api/auth/bootstrap-admin`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({
      full_name: 'Charts System Admin',
      email: 'admin.charts@pothsheba.bd',
      phone: '+8801713000001',
      password,
    }),
  });
  assert.equal(adminBoot.status, 201);
  const adminCookie = extractCookieValue(adminBoot);

  // 3. Verify clean empty DB state before any reports/sensors exist
  const emptyChartsRes = await fetch(`${srv.baseUrl}/api/dashboard/charts`, {
    headers: jsonHeaders(adminCookie),
  });
  assert.equal(emptyChartsRes.status, 200);
  const emptyChartsBody = (await emptyChartsRes.json()) as { charts: AnalyticsSummaryDto };
  assert.equal(emptyChartsBody.charts.summary.total_reports, 0);
  assert.equal(emptyChartsBody.charts.trends_over_time.length, 0);
  assert.equal(emptyChartsBody.charts.by_area.length, 0);
  assert.equal(emptyChartsBody.charts.by_category.length, 0);
  assert.equal(emptyChartsBody.charts.iot_analytics?.total_sensors, 0);
  assert.equal(emptyChartsBody.charts.iot_analytics?.total_readings, 0);

  const emptyMapRes = await fetch(`${srv.baseUrl}/api/map/reports`, {
    headers: jsonHeaders(),
  });
  assert.equal(emptyMapRes.status, 200);
  const emptyMapBody = (await emptyMapRes.json()) as SmartMapResponseDto;
  assert.equal(emptyMapBody.mappedReports.length, 0);
  assert.equal(emptyMapBody.unmappedReports.length, 0);
  assert.equal(emptyMapBody.affectedAreas.length, 0);
  assert.equal(emptyMapBody.availableAreas.length, 0);

  // 4. Create all 6 stakeholder accounts (2 citizens, 2 maintenance teams, municipal, traffic, iot)
  const stakeSpecs = [
    { full_name: 'Citizen Alpha', email: 'cit.a@pothsheba.bd', phone: '+8801713000002', role: 'citizen' },
    { full_name: 'Citizen Beta', email: 'cit.b@pothsheba.bd', phone: '+8801713000003', role: 'citizen' },
    { full_name: 'Municipal Ops', email: 'mun.ops@pothsheba.bd', phone: '+8801713000004', role: 'municipal_authority' },
    { full_name: 'Maint Crew One', email: 'maint.1@pothsheba.bd', phone: '+8801713000005', role: 'maintenance_team' },
    { full_name: 'Maint Crew Two', email: 'maint.2@pothsheba.bd', phone: '+8801713000006', role: 'maintenance_team' },
    { full_name: 'Traffic Safety', email: 'traffic@pothsheba.bd', phone: '+8801713000007', role: 'traffic_safety' },
    { full_name: 'IoT Telemetry', email: 'iot@pothsheba.bd', phone: '+8801713000008', role: 'iot_data_team' },
  ];
  const userIds: Record<string, string> = {};
  for (const spec of stakeSpecs) {
    const res = await fetch(`${srv.baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: jsonHeaders(adminCookie),
      body: JSON.stringify({ ...spec, account_status: 'active', password }),
    });
    assert.equal(res.status, 201);
    const body = (await res.json()) as { user: { user_id: string } };
    userIds[spec.email] = body.user.user_id;
  }

  const citACookie = await loginAs(srv.baseUrl, 'cit.a@pothsheba.bd', password);
  const citBCookie = await loginAs(srv.baseUrl, 'cit.b@pothsheba.bd', password);
  const munCookie = await loginAs(srv.baseUrl, 'mun.ops@pothsheba.bd', password);
  const maint1Cookie = await loginAs(srv.baseUrl, 'maint.1@pothsheba.bd', password);
  const trafficCookie = await loginAs(srv.baseUrl, 'traffic@pothsheba.bd', password);
  const iotCookie = await loginAs(srv.baseUrl, 'iot@pothsheba.bd', password);

  // 5. Submit citizen reports across distinct areas and categories
  async function submitReport(
    cookie: string,
    payload: {
      title: string;
      description: string;
      category_id: string;
      latitude: number;
      longitude: number;
      address: string;
      area_name: string;
    }
  ): Promise<string> {
    const fd = new FormData();
    fd.append('title', payload.title);
    fd.append('description', payload.description);
    fd.append('category_id', payload.category_id);
    fd.append('latitude', String(payload.latitude));
    fd.append('longitude', String(payload.longitude));
    fd.append('address', payload.address);
    fd.append('area_name', payload.area_name);
    const res = await fetch(`${srv.baseUrl}/api/reports`, {
      method: 'POST',
      headers: { Cookie: cookie, 'X-Requested-With': 'PothSheba-SPA' },
      body: fd,
    });
    assert.equal(res.status, 201);
    const body = (await res.json()) as { report: { report_id: string } };
    return body.report.report_id;
  }

  const r1 = await submitReport(citACookie, {
    title: 'Mirpur 10 deep pothole near circle',
    description: 'Deep pothole near bus stop blocking left lane.',
    category_id: 'cat_pothole',
    latitude: 23.8069,
    longitude: 90.3687,
    address: 'Mirpur 10 Circle',
    area_name: 'Mirpur, Dhaka',
  });
  const r2 = await submitReport(citACookie, {
    title: 'Mirpur 11 waterlogging knee-deep',
    description: 'Drainage overflow after rain.',
    category_id: 'cat_waterlogging',
    latitude: 23.8185,
    longitude: 90.3654,
    address: 'Mirpur 11 Road 3',
    area_name: 'Mirpur, Dhaka',
  });
  const r3 = await submitReport(citBCookie, {
    title: 'Motijheel broken streetlight hazard',
    description: 'Unlit intersection causing night traffic risk.',
    category_id: 'cat_streetlight',
    latitude: 23.733,
    longitude: 90.4172,
    address: 'Motijheel Commercial Area',
    area_name: 'Motijheel, Dhaka',
  });
  const r4Unmapped = await submitReport(citBCookie, {
    title: 'Unmapped coordinates boundary check',
    description: 'Submitted with coordinates then marked outside Bangladesh bounds.',
    category_id: 'cat_hazard',
    latitude: 23.7461,
    longitude: 90.3742,
    address: 'Dhanmondi 27 Junction',
    area_name: 'Dhanmondi, Dhaka',
  });

  // 6. Validate/assign/complete r1 (Maint 1 -> resolved), assign r3 (Maint 2 -> in_progress)
  const validateR1 = await fetch(`${srv.baseUrl}/api/authority/reports/${r1}/status`, {
    method: 'PATCH',
    headers: jsonHeaders(munCookie),
    body: JSON.stringify({ status: 'validated', remarks: 'Verified field photo' }),
  });
  assert.equal(validateR1.status, 200);

  const assignR1 = await fetch(`${srv.baseUrl}/api/maintenance/assignments`, {
    method: 'POST',
    headers: jsonHeaders(munCookie),
    body: JSON.stringify({
      report_id: r1,
      assigned_to: userIds['maint.1@pothsheba.bd'],
      due_date: '2026-12-20',
    }),
  });
  assert.equal(assignR1.status, 201);
  const assignR1Body = (await assignR1.json()) as { assignment: { assignment_id: string } };

  const inspR1 = await fetch(
    `${srv.baseUrl}/api/maintenance/assignments/${assignR1Body.assignment.assignment_id}/updates`,
    {
      method: 'POST',
      headers: jsonHeaders(maint1Cookie),
      body: JSON.stringify({ update_type: 'inspection', remarks: 'Crew dispatched' }),
    }
  );
  assert.equal(inspR1.status, 201);

  const progR1 = await fetch(
    `${srv.baseUrl}/api/maintenance/assignments/${assignR1Body.assignment.assignment_id}/updates`,
    {
      method: 'POST',
      headers: jsonHeaders(maint1Cookie),
      body: JSON.stringify({ update_type: 'progress', remarks: 'Asphalt compaction underway' }),
    }
  );
  assert.equal(progR1.status, 201);

  const compR1 = await fetch(
    `${srv.baseUrl}/api/maintenance/assignments/${assignR1Body.assignment.assignment_id}/updates`,
    {
      method: 'POST',
      headers: jsonHeaders(maint1Cookie),
      body: JSON.stringify({ update_type: 'resolution', remarks: 'Asphalt patched' }),
    }
  );
  assert.equal(compR1.status, 201);

  const resolveR1 = await fetch(`${srv.baseUrl}/api/authority/reports/${r1}/status`, {
    method: 'PATCH',
    headers: jsonHeaders(munCookie),
    body: JSON.stringify({ status: 'resolved', remarks: 'Verified fixed' }),
  });
  assert.equal(resolveR1.status, 200);

  // Assign r3 to Maint Crew Two (so Maint Crew One's scoped view must NOT include Maint Crew Two)
  const valR3 = await fetch(`${srv.baseUrl}/api/authority/reports/${r3}/status`, {
    method: 'PATCH',
    headers: jsonHeaders(munCookie),
    body: JSON.stringify({ status: 'validated', remarks: 'Confirmed hazard' }),
  });
  assert.equal(valR3.status, 200);
  const assignR3 = await fetch(`${srv.baseUrl}/api/maintenance/assignments`, {
    method: 'POST',
    headers: jsonHeaders(munCookie),
    body: JSON.stringify({
      report_id: r3,
      assigned_to: userIds['maint.2@pothsheba.bd'],
      due_date: '2026-12-25',
    }),
  });
  assert.equal(assignR3.status, 201);

  // 7. Adjust timestamps directly in SQLite so r1 is submitted in 2026-10-05 and resolved in 2026-11-12,
  //    r2 submitted in 2026-10-08, r3 submitted in 2026-11-02, r4Unmapped submitted in 2026-11-15
  //    plus add AI analysis on r1 & r2 (leaving r3/r4 unclassified)
  const directDb = createDatabaseConnection(srv.dbPath);
  directDb
    .prepare(`UPDATE problem_reports SET submitted_at = '2026-10-05T09:00:00.000Z' WHERE report_id = ?`)
    .run(r1);
  directDb
    .prepare(`UPDATE problem_reports SET submitted_at = '2026-10-08T10:00:00.000Z' WHERE report_id = ?`)
    .run(r2);
  directDb
    .prepare(`UPDATE problem_reports SET submitted_at = '2026-11-02T11:00:00.000Z' WHERE report_id = ?`)
    .run(r3);
  directDb
    .prepare(`UPDATE problem_reports SET submitted_at = '2026-11-15T12:00:00.000Z' WHERE report_id = ?`)
    .run(r4Unmapped);
  directDb
    .prepare(
      `UPDATE location_data
       SET latitude = 51.5074, longitude = -0.1278
       WHERE location_id = (SELECT location_id FROM problem_reports WHERE report_id = ?)`
    )
    .run(r4Unmapped);
  directDb
    .prepare(
      `UPDATE report_history
       SET changed_at = '2026-11-12T15:30:00.000Z'
       WHERE report_id = ? AND new_status = 'resolved'`
    )
    .run(r1);
  directDb
    .prepare(
      `INSERT INTO ai_analysis_records
       (analysis_id, report_id, detected_problem, severity_level, confidence_score, priority_score, analyzed_at)
       VALUES
       ('ai_test_r1', ?, '["pothole"]', 'high', 0.91, 82, '2026-10-05T09:05:00.000Z'),
       ('ai_test_r2', ?, '["waterlogging"]', 'critical', 0.95, 93, '2026-10-08T10:05:00.000Z')`
    )
    .run(r1, r2);
  directDb.close();

  // 8. Register physical + simulated IoT sensors and ingest readings
  const sPhysRes = await fetch(`${srv.baseUrl}/api/iot/sensors`, {
    method: 'POST',
    headers: jsonHeaders(iotCookie),
    body: JSON.stringify({
      sensor_id: 'SENS-PHY-MIRPUR-11',
      sensor_type: 'water_depth',
      source_type: 'physical_iot',
      sensor_status: 'online',
      latitude: 23.8185,
      longitude: 90.3654,
      address: 'Mirpur 11 Culvert',
      area_name: 'Mirpur, Dhaka',
    }),
  });
  assert.equal(sPhysRes.status, 201);
  const sPhys = (await sPhysRes.json()) as { sensor: { sensor_id: string } };

  const sSimRes = await fetch(`${srv.baseUrl}/api/iot/sensors`, {
    method: 'POST',
    headers: jsonHeaders(iotCookie),
    body: JSON.stringify({
      sensor_id: 'SENS-SIM-MOTI-01',
      sensor_type: 'road_vibration',
      source_type: 'simulated_iot',
      sensor_status: 'intermittent',
      latitude: 23.733,
      longitude: 90.4172,
      address: 'Motijheel Bridge',
      area_name: 'Motijheel, Dhaka',
    }),
  });
  assert.equal(sSimRes.status, 201);
  const sSim = (await sSimRes.json()) as { sensor: { sensor_id: string } };

  const ingestElev = await fetch(`${srv.baseUrl}/api/iot/ingest`, {
    method: 'POST',
    headers: jsonHeaders(iotCookie),
    body: JSON.stringify({
      sensor_id: sPhys.sensor.sensor_id,
      report_id: r2,
      source_type: 'physical_iot',
      data_type: 'water_depth_cm',
      value: 22.5,
      unit: 'cm',
    }),
  });
  assert.equal(ingestElev.status, 201);

  const ingestNormal = await fetch(`${srv.baseUrl}/api/iot/ingest`, {
    method: 'POST',
    headers: jsonHeaders(iotCookie),
    body: JSON.stringify({
      sensor_id: sSim.sensor.sensor_id,
      source_type: 'simulated_iot',
      data_type: 'road_vibration',
      value: 0.4,
      unit: 'g',
    }),
  });
  assert.equal(ingestNormal.status, 201);

  // 9. Verify Monthly vs Weekly vs Daily granularity & resolved date attribution
  const monthlyRes = await fetch(`${srv.baseUrl}/api/analytics?granularity=monthly`, {
    headers: jsonHeaders(munCookie),
  });
  assert.equal(monthlyRes.status, 200);
  const monthlyData = ((await monthlyRes.json()) as { analytics: AnalyticsSummaryDto }).analytics;
  assert.equal(monthlyData.summary.total_reports, 4);
  assert.equal(monthlyData.summary.resolved_reports, 1);
  assert.equal(monthlyData.by_severity.high, 1);
  assert.equal(monthlyData.by_severity.critical, 1);
  assert.equal(monthlyData.by_severity.unclassified, 2);
  assert.equal(monthlyData.by_priority.unclassified, 2);
  assert.equal(monthlyData.map_coverage.mapped_reports, 3);
  assert.equal(monthlyData.map_coverage.unmapped_reports, 1);
  assert.equal(monthlyData.maintenance_workload.length, 2);
  assert.equal(monthlyData.iot_analytics?.total_sensors, 2);
  assert.equal(monthlyData.iot_analytics?.real_sensors, 1);
  assert.equal(monthlyData.iot_analytics?.simulated_sensors, 1);
  assert.equal(monthlyData.iot_analytics?.elevated_or_critical_readings, 1);

  const octBucket = monthlyData.trends_over_time.find((b) => b.date === '2026-10');
  const novBucket = monthlyData.trends_over_time.find((b) => b.date === '2026-11');
  assert.ok(octBucket && novBucket);
  assert.equal(octBucket.submitted_count, 2);
  assert.equal(octBucket.resolved_count, 0, 'r1 must NOT be counted resolved in submission month');
  assert.equal(novBucket.submitted_count, 2);
  assert.equal(novBucket.resolved_count, 1, 'r1 must be counted resolved in report_history resolved month');

  // Weekly granularity verification (2026-10-05 is a Monday UTC)
  const weeklyRes = await fetch(`${srv.baseUrl}/api/analytics?granularity=weekly`, {
    headers: jsonHeaders(adminCookie),
  });
  assert.equal(weeklyRes.status, 200);
  const weeklyData = ((await weeklyRes.json()) as { analytics: AnalyticsSummaryDto }).analytics;
  assert.equal(weeklyData.filters_applied.granularity, 'weekly');
  const weekOct5 = weeklyData.trends_over_time.find((b) => b.date === '2026-10-05');
  assert.equal(weekOct5?.submitted_count, 2);

  // 10. Strict Role Privacy Verification on /api/dashboard/charts and /api/analytics
  // 10a. Citizen A sees strictly own 2 reports, zero maintenance workload, zero IoT telemetry, aggregate nearby areas only
  const citAChartsRes = await fetch(`${srv.baseUrl}/api/dashboard/charts?granularity=monthly`, {
    headers: jsonHeaders(citACookie),
  });
  assert.equal(citAChartsRes.status, 200);
  const citACharts = ((await citAChartsRes.json()) as { charts: AnalyticsSummaryDto }).charts;
  assert.equal(citACharts.chart_scope, 'citizen_own_analytics');
  assert.equal(citACharts.summary.total_reports, 2);
  assert.equal(citACharts.maintenance_workload.length, 0);
  assert.equal(citACharts.iot_analytics, null);
  assert.ok((citACharts.nearby_public_areas?.length ?? 0) >= 2);
  // Ensure /api/analytics still enforces 403 for Citizen
  const citAnalyticsForbidden = await fetch(`${srv.baseUrl}/api/analytics`, {
    headers: jsonHeaders(citACookie),
  });
  assert.equal(citAnalyticsForbidden.status, 403);

  // 10b. Maintenance Crew One sees strictly own assigned reports (1) and strictly own workload row (excludes Maint Crew Two)
  const maint1ChartsRes = await fetch(`${srv.baseUrl}/api/dashboard/charts`, {
    headers: jsonHeaders(maint1Cookie),
  });
  assert.equal(maint1ChartsRes.status, 200);
  const maint1Charts = ((await maint1ChartsRes.json()) as { charts: AnalyticsSummaryDto }).charts;
  assert.equal(maint1Charts.chart_scope, 'maintenance_own_performance');
  assert.equal(maint1Charts.summary.total_reports, 1);
  assert.equal(maint1Charts.maintenance_workload.length, 1);
  assert.equal(maint1Charts.maintenance_workload[0].user_id, userIds['maint.1@pothsheba.bd']);
  assert.equal(maint1Charts.maintenance_workload[0].verified_resolved_count, 1);
  assert.equal(maint1Charts.iot_analytics, null);

  // 10c. IoT Data Team gets iot_telemetry_only (no citizen report details / zero maintenance workload)
  const iotChartsRes = await fetch(`${srv.baseUrl}/api/dashboard/charts`, {
    headers: jsonHeaders(iotCookie),
  });
  assert.equal(iotChartsRes.status, 200);
  const iotCharts = ((await iotChartsRes.json()) as { charts: AnalyticsSummaryDto }).charts;
  assert.equal(iotCharts.chart_scope, 'iot_telemetry_only');
  assert.equal(iotCharts.summary.total_reports, 0);
  assert.equal(iotCharts.by_area.length, 0);
  assert.equal(iotCharts.maintenance_workload.length, 0);
  assert.equal(iotCharts.iot_analytics?.total_sensors, 2);
  assert.equal(iotCharts.iot_analytics?.total_readings, 2);

  // 10d. Traffic & Safety gets hazard-scoped analytics + IoT telemetry, zero maintenance workload
  const trafficChartsRes = await fetch(`${srv.baseUrl}/api/dashboard/charts`, {
    headers: jsonHeaders(trafficCookie),
  });
  assert.equal(trafficChartsRes.status, 200);
  const trafficCharts = ((await trafficChartsRes.json()) as { charts: AnalyticsSummaryDto }).charts;
  assert.equal(trafficCharts.chart_scope, 'traffic_hazard_analytics');
  assert.equal(trafficCharts.summary.total_reports, 4);
  assert.equal(trafficCharts.maintenance_workload.length, 0);
  assert.equal(trafficCharts.iot_analytics?.total_sensors, 2);

  // 11. Smart Map area filter + ranked Affected Areas + separation of unmapped coordinates
  const mapAllRes = await fetch(`${srv.baseUrl}/api/map/reports`, {
    headers: jsonHeaders(),
  });
  assert.equal(mapAllRes.status, 200);
  const mapAll = (await mapAllRes.json()) as SmartMapResponseDto;
  assert.equal(mapAll.mappedReports.length, 3);
  assert.equal(mapAll.unmappedReports.length, 1);
  assert.equal(mapAll.unmappedReports[0].report_id, r4Unmapped);
  assert.equal(mapAll.affectedAreas[0].area_name, 'Mirpur, Dhaka');
  assert.equal(mapAll.affectedAreas[0].total_reports, 2);
  assert.ok(mapAll.availableAreas.includes('Mirpur, Dhaka'));
  assert.ok(mapAll.availableAreas.includes('Motijheel, Dhaka'));

  const mapMirpurRes = await fetch(`${srv.baseUrl}/api/map/reports?area=${encodeURIComponent('Mirpur, Dhaka')}`, {
    headers: jsonHeaders(),
  });
  assert.equal(mapMirpurRes.status, 200);
  const mapMirpur = (await mapMirpurRes.json()) as SmartMapResponseDto;
  assert.equal(mapMirpur.mappedReports.length, 2);
  assert.equal(mapMirpur.unmappedReports.length, 0);
  assert.equal(mapMirpur.affectedAreas.length, 1);
  assert.equal(mapMirpur.affectedAreas[0].area_name, 'Mirpur, Dhaka');
});
