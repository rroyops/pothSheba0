import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApiApp } from '../../server.ts';
import { closeDatabase, createDatabaseConnection } from '../db/connection.ts';
import { runMigrations } from '../db/migrate.ts';
import { resetSessionRevocationCacheForTests, SESSION_COOKIE_NAME } from '../security/session.ts';

const SAMPLE_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c49444154789c636060600000000400012734270a0000000049454e44ae426082',
  'hex'
);

function extractCookiePair(res: Response, name = SESSION_COOKIE_NAME): string {
  const setCookie = res.headers.get('set-cookie');
  assert.ok(setCookie, 'Expected Set-Cookie header');
  return setCookie.split(';')[0];
}

function jsonHeaders(cookie?: string, extra?: Record<string, string>) {
  return {
    'Content-Type': 'application/json',
    'X-Requested-With': 'PothSheba-SPA',
    ...(cookie ? { Cookie: cookie } : {}),
    ...(extra ?? {}),
  };
}

async function startIsolatedAuditServer() {
  const dataRoot = path.join(process.cwd(), 'data');
  fs.mkdirSync(dataRoot, { recursive: true });
  const tempDir = fs.mkdtempSync(path.join(dataRoot, 'test-phase9-'));
  const uploadsDir = path.join(tempDir, 'uploads');

  const prevDbPath = process.env.DATABASE_PATH;
  const prevUploadsDir = process.env.UPLOADS_DIR;
  const prevSecret = process.env.SESSION_SECRET;
  const prevGeminiKey = process.env.GEMINI_API_KEY;

  process.env.DATABASE_PATH = path.join(tempDir, 'phase9-e2e.sqlite');
  process.env.UPLOADS_DIR = uploadsDir;
  process.env.SESSION_SECRET = 'pothsheba_phase9_e2e_audit_test_secret_0123456789';
  delete process.env.GEMINI_API_KEY;

  closeDatabase();
  resetSessionRevocationCacheForTests();
  const db = createDatabaseConnection(process.env.DATABASE_PATH);
  runMigrations(db);
  db.close();

  const app = createApiApp({
    rateLimits: {
      login: { max: 50, windowMs: 60_000 },
      signup: { max: 50, windowMs: 60_000 },
      passwordOps: { max: 50, windowMs: 60_000 },
      ai: { max: 50, windowMs: 60_000 },
      iot: { max: 50, windowMs: 60_000 },
    },
  });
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
    },
  };
}

test('Phase 9 E2E Audit: empty-DB zero states, 6-role full lifecycle, traffic_safety read-only evidence guard, and suspension invalidation', async () => {
  const env = await startIsolatedAuditServer();
  const { baseUrl, dbPath } = env;

  try {
    // 1. Verify 12-table schema & empty-DB zero states
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthBody = (await healthRes.json()) as {
      status: string;
      database: {
        connected: boolean;
        foreignKeysEnabled: boolean;
        schemaVersion: number;
        expectedTableCount: number;
        missingTables: string[];
      };
    };
    assert.equal(healthBody.status, 'ok');
    assert.equal(healthBody.database.connected, true);
    assert.equal(healthBody.database.foreignKeysEnabled, true);
    assert.equal(healthBody.database.schemaVersion, 3);
    assert.equal(healthBody.database.expectedTableCount, 12);
    assert.equal(healthBody.database.missingTables.length, 0);

    const schemaBody = (await (await fetch(`${baseUrl}/api/foundation/schema`)).json()) as {
      tableCount: number;
    };
    assert.equal(schemaBody.tableCount, 12);

    const emptyMap = (await (await fetch(`${baseUrl}/api/map/reports`)).json()) as {
      mappedReports: unknown[];
      unmappedReports: unknown[];
      summary: { totalMatched: number };
    };
    assert.equal(emptyMap.summary.totalMatched, 0);
    assert.equal(emptyMap.mappedReports.length, 0);
    assert.equal(emptyMap.unmappedReports.length, 0);

    // 2. Bootstrap Admin + verify second bootstrap fails + empty-DB Admin dashboard/analytics zero states
    const bootRes = await fetch(`${baseUrl}/api/auth/bootstrap-admin`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({
        full_name: 'Phase9 Root Admin',
        email: 'admin9@pothsheba.bd',
        phone: '+8801799000001',
        password: 'AdminPass!2026',
      }),
    });
    assert.equal(bootRes.status, 201);
    const adminCookie = extractCookiePair(bootRes);

    const secondBoot = await fetch(`${baseUrl}/api/auth/bootstrap-admin`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({
        full_name: 'Dup Admin',
        email: 'dup-admin9@pothsheba.bd',
        phone: '+8801799000099',
        password: 'AdminPass!2026',
      }),
    });
    assert.equal(secondBoot.status, 409);

    const emptyDash = (await (
      await fetch(`${baseUrl}/api/dashboard/overview`, { headers: { Cookie: adminCookie } })
    ).json()) as {
      overview: {
        kpis: Array<{ key: string; value: number }>;
        items: unknown[];
      };
    };
    assert.equal(emptyDash.overview.items.length, 0);
    assert.equal(emptyDash.overview.kpis.find((k) => k.key === 'total_reports')?.value, 0);

    const emptyAnalytics = (await (
      await fetch(`${baseUrl}/api/analytics`, { headers: { Cookie: adminCookie } })
    ).json()) as {
      analytics: {
        summary: { total_reports: number; resolution_rate_percent: number; average_priority_score: number | null };
      };
    };
    assert.equal(emptyAnalytics.analytics.summary.total_reports, 0);
    assert.equal(emptyAnalytics.analytics.summary.resolution_rate_percent, 0);
    assert.equal(emptyAnalytics.analytics.summary.average_priority_score, null);

    // 3. Provision all remaining stakeholder roles + Citizen self-signup (and role self-assignment rejection)
    const provisionAndLogin = async (
      full_name: string,
      email: string,
      phone: string,
      role: string
    ) => {
      const createRes = await fetch(`${baseUrl}/api/admin/users`, {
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
      assert.equal(createRes.status, 201);
      const created = (await createRes.json()) as { user: { user_id: string } };
      const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify({ email, password: 'StaffPass!2026' }),
      });
      assert.equal(loginRes.status, 200);
      return { cookie: extractCookiePair(loginRes), userId: created.user.user_id };
    };

    const municipal = await provisionAndLogin(
      'Municipal Officer',
      'muni9@pothsheba.bd',
      '+8801799000002',
      'municipal_authority'
    );
    const maint = await provisionAndLogin(
      'Maintenance Crew',
      'maint9@pothsheba.bd',
      '+8801799000003',
      'maintenance_team'
    );
    const traffic = await provisionAndLogin(
      'Traffic Inspector',
      'traffic9@pothsheba.bd',
      '+8801799000004',
      'traffic_safety'
    );
    const iot = await provisionAndLogin(
      'IoT Engineer',
      'iot9@pothsheba.bd',
      '+8801799000005',
      'iot_data_team'
    );

    const privAttempt = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({
        full_name: 'Privilege Escalator',
        email: 'esc@pothsheba.bd',
        phone: '+8801799000006',
        password: 'CitizenPass!2026',
        role: 'administrator',
      }),
    });
    assert.equal(privAttempt.status, 403);

    const citizenSignup = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({
        full_name: 'Citizen Nine',
        email: 'citizen9@pothsheba.bd',
        phone: '+880 1799-000010',
        password: 'CitizenPass!2026',
      }),
    });
    assert.equal(citizenSignup.status, 201);
    const citizenCookie = extractCookiePair(citizenSignup);
    const citizenUser = ((await citizenSignup.json()) as { user: { user_id: string } }).user;

    // Normalized phone duplicate rejected cleanly
    const dupPhoneRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({
        full_name: 'Citizen Dup Phone',
        email: 'citizendup9@pothsheba.bd',
        phone: '01799000010',
        password: 'CitizenPass!2026',
      }),
    });
    assert.equal(dupPhoneRes.status, 409);

    // 4. Citizen submits waterlogging report with valid PNG evidence (FR4-FR6)
    const repForm = new FormData();
    repForm.append('title', 'Severe Waterlogging on Mirpur-10 Main Corridor');
    repForm.append('description', 'Knee-deep standing water blocking drainage grates and slowing buses.');
    repForm.append('category_id', 'cat_waterlogging');
    repForm.append('latitude', '23.8069');
    repForm.append('longitude', '90.3687');
    repForm.append('address', 'Begum Rokeya Sarani');
    repForm.append('area_name', 'Mirpur-10, Dhaka');
    repForm.append('evidence', new Blob([SAMPLE_PNG_BUFFER], { type: 'image/png' }), 'flood.png');

    const repRes = await fetch(`${baseUrl}/api/reports`, {
      method: 'POST',
      headers: { Cookie: citizenCookie, 'X-Requested-With': 'PothSheba-SPA' },
      body: repForm,
    });
    assert.equal(repRes.status, 201);
    const citizenReportId = ((await repRes.json()) as { report: { report_id: string } }).report.report_id;

    // 5. Traffic & Safety can submit OWN report (FR8) and attach evidence to OWN report,
    //    but MUST receive 403 attaching evidence to Citizen's report (Phase 9 read-only oversight fix)
    const trafficOwnForm = new FormData();
    trafficOwnForm.append('title', 'Broken Signal Mast at Farmgate Intersection');
    trafficOwnForm.append('description', 'Traffic safety inspection logged damaged median barrier and hazard.');
    trafficOwnForm.append('category_id', 'cat_hazard');
    trafficOwnForm.append('latitude', '23.7561');
    trafficOwnForm.append('longitude', '90.3872');
    trafficOwnForm.append('address', 'Kazi Nazrul Islam Avenue');
    trafficOwnForm.append('area_name', 'Farmgate, Dhaka');
    const trafficOwnRes = await fetch(`${baseUrl}/api/reports`, {
      method: 'POST',
      headers: { Cookie: traffic.cookie, 'X-Requested-With': 'PothSheba-SPA' },
      body: trafficOwnForm,
    });
    assert.equal(trafficOwnRes.status, 201);
    const trafficOwnId = ((await trafficOwnRes.json()) as { report: { report_id: string } }).report.report_id;

    const trafficOwnEv = new FormData();
    trafficOwnEv.append('evidence', new Blob([SAMPLE_PNG_BUFFER], { type: 'image/png' }), 'own.png');
    assert.equal(
      (
        await fetch(`${baseUrl}/api/reports/${trafficOwnId}/evidence`, {
          method: 'POST',
          headers: { Cookie: traffic.cookie, 'X-Requested-With': 'PothSheba-SPA' },
          body: trafficOwnEv,
        })
      ).status,
      201
    );

    const trafficOtherEv = new FormData();
    trafficOtherEv.append('evidence', new Blob([SAMPLE_PNG_BUFFER], { type: 'image/png' }), 'tamper.png');
    const trafficOtherEvRes = await fetch(`${baseUrl}/api/reports/${citizenReportId}/evidence`, {
      method: 'POST',
      headers: { Cookie: traffic.cookie, 'X-Requested-With': 'PothSheba-SPA' },
      body: trafficOtherEv,
    });
    assert.equal(trafficOtherEvRes.status, 403);
    assert.equal(((await trafficOtherEvRes.json()) as { code: string }).code, 'FORBIDDEN_ROLE');

    // Traffic & Safety cannot mutate authority details/status/assignments/resolution
    assert.equal(
      (
        await fetch(`${baseUrl}/api/authority/reports/${citizenReportId}`, {
          method: 'PATCH',
          headers: jsonHeaders(traffic.cookie),
          body: JSON.stringify({ title: 'Unauthorized Edit', remarks: 'Traffic cannot edit' }),
        })
      ).status,
      403
    );

    // 6. IoT registration + ingestion + AI Rule-Based Fallback analysis (FR11-FR17)
    assert.equal(
      (
        await fetch(`${baseUrl}/api/iot/sensors`, {
          method: 'POST',
          headers: jsonHeaders(iot.cookie),
          body: JSON.stringify({
            sensor_id: 'IOT-P9-WD-01',
            sensor_type: 'water_depth',
            source_type: 'simulated_iot',
            sensor_status: 'online',
            latitude: 23.8071,
            longitude: 90.369,
            address: 'Mirpur-10 Drainage Pit',
            area_name: 'Mirpur-10, Dhaka',
          }),
        })
      ).status,
      201
    );

    const ingestRes = await fetch(`${baseUrl}/api/iot/ingest`, {
      method: 'POST',
      headers: jsonHeaders(iot.cookie),
      body: JSON.stringify({
        sensor_id: 'IOT-P9-WD-01',
        reading_id: 'RD-P9-001',
        report_id: citizenReportId,
        data_type: 'water_depth',
        value: 34.5,
        unit: 'cm',
        source_type: 'simulated_iot',
      }),
    });
    assert.equal(ingestRes.status, 201);

    const aiRes = await fetch(`${baseUrl}/api/ai/analyze`, {
      method: 'POST',
      headers: jsonHeaders(iot.cookie),
      body: JSON.stringify({ report_id: citizenReportId, reading_id: 'RD-P9-001' }),
    });
    assert.equal(aiRes.status, 201);
    const aiBody = (await aiRes.json()) as {
      analysis: {
        analysis_source: string;
        fallback_reason: string;
        severity_level: string;
        priority_score: number;
      };
    };
    assert.equal(aiBody.analysis.analysis_source, 'rule_based_fallback');
    assert.equal(aiBody.analysis.fallback_reason, 'GEMINI_API_KEY_UNAVAILABLE');
    assert.equal(aiBody.analysis.severity_level, 'critical');
    assert.ok(aiBody.analysis.priority_score >= 85);

    // 7. Smart Map, Waterlogging, Hazard Monitoring, and Alerts (FR18-FR22)
    // Insert one legacy/corrupt out-of-bounds report directly in DB to verify unmapped handling without fabricating coords
    const directDb = createDatabaseConnection(dbPath);
    directDb
      .prepare(
        `INSERT INTO location_data (location_id, latitude, longitude, address, area_name)
         VALUES ('loc_bad_bounds', 51.5074, -0.1278, 'External Coords', 'Out of Bounds')`
      )
      .run();
    directDb
      .prepare(
        `INSERT INTO problem_reports (report_id, user_id, category_id, location_id, title, description, current_status, submitted_at)
         VALUES ('PS-2026-BADCOORD', ?, 'cat_pothole', 'loc_bad_bounds', 'Out of bounds test', 'Verify unmapped reporting', 'submitted', ?)`
      )
      .run(citizenUser.user_id, new Date().toISOString());
    directDb.close();

    const mapData = (await (await fetch(`${baseUrl}/api/map/reports`)).json()) as {
      mappedReports: Array<{ report_id: string }>;
      unmappedReports: Array<{ report_id: string; coordinate_issue: string }>;
    };
    assert.equal(mapData.mappedReports.length, 2);
    assert.equal(mapData.unmappedReports.length, 1);
    assert.equal(mapData.unmappedReports[0].report_id, 'PS-2026-BADCOORD');
    assert.equal(mapData.unmappedReports[0].coordinate_issue, 'outside_bangladesh_bounds');

    const mapFiltered = (await (
      await fetch(`${baseUrl}/api/map/reports?category_id=cat_waterlogging&severity=critical`)
    ).json()) as {
      mappedReports: Array<{ report_id: string }>;
    };
    assert.deepEqual(
      mapFiltered.mappedReports.map((r) => r.report_id),
      [citizenReportId]
    );

    const waterMonitor = (await (
      await fetch(`${baseUrl}/api/monitoring/waterlogging`, { headers: { Cookie: traffic.cookie } })
    ).json()) as {
      summary: { totalReports: number; criticalSensors: number; simulatedSensorCount: number };
    };
    assert.equal(waterMonitor.summary.totalReports, 1);
    assert.equal(waterMonitor.summary.criticalSensors, 1);
    assert.equal(waterMonitor.summary.simulatedSensorCount, 1);

    // Alerts deduplication & read/unread
    const citizenAlerts = (await (
      await fetch(`${baseUrl}/api/alerts`, { headers: { Cookie: citizenCookie } })
    ).json()) as { alerts: unknown[]; isAlertRecipientRole: boolean };
    assert.equal(citizenAlerts.isAlertRecipientRole, false);
    assert.equal(citizenAlerts.alerts.length, 0);

    const muniAlertsBefore = (await (
      await fetch(`${baseUrl}/api/alerts`, { headers: { Cookie: municipal.cookie } })
    ).json()) as { alerts: Array<{ alert_id: string; is_read: boolean }>; unreadCount: number };
    assert.ok(muniAlertsBefore.unreadCount >= 2);

    const evalAgain = (await (
      await fetch(`${baseUrl}/api/alerts/evaluate`, {
        method: 'POST',
        headers: jsonHeaders(municipal.cookie),
        body: JSON.stringify({ report_id: citizenReportId }),
      })
    ).json()) as { createdCount: number };
    assert.equal(evalAgain.createdCount, 0);

    assert.equal(
      (
        await fetch(`${baseUrl}/api/alerts/${muniAlertsBefore.alerts[0].alert_id}/read`, {
          method: 'PATCH',
          headers: jsonHeaders(municipal.cookie),
          body: JSON.stringify({ is_read: true }),
        })
      ).status,
      200
    );

    // 8. Authority Review, FR10 update, FR24 assignment, FR25-FR26 rework & verification
    const fr10Res = await fetch(`${baseUrl}/api/authority/reports/${citizenReportId}`, {
      method: 'PATCH',
      headers: jsonHeaders(municipal.cookie),
      body: JSON.stringify({
        address: 'Begum Rokeya Sarani — Northbound Bus Bay',
        remarks: 'Clarified drainage inlet coordinates during review.',
      }),
    });
    assert.equal(fr10Res.status, 200);

    // Cannot resolve directly without maintenance completion request
    assert.equal(
      (
        await fetch(`${baseUrl}/api/reports/${citizenReportId}/status`, {
          method: 'PATCH',
          headers: jsonHeaders(municipal.cookie),
          body: JSON.stringify({ status: 'resolved', remarks: 'Cannot skip maintenance' }),
        })
      ).status,
      409
    );

    const assignRes = await fetch(`${baseUrl}/api/maintenance/assignments`, {
      method: 'POST',
      headers: jsonHeaders(municipal.cookie),
      body: JSON.stringify({
        report_id: citizenReportId,
        assigned_to: maint.userId,
        due_date: '2026-12-30',
        remarks: 'Deploy pump truck and clear drainage pit',
      }),
    });
    assert.equal(assignRes.status, 201);
    const assignmentId = ((await assignRes.json()) as { assignment: { assignment_id: string } })
      .assignment.assignment_id;

    // Assigned Maintenance Team logs inspection, progress, after-repair PNG, and completion request
    assert.equal(
      (
        await fetch(`${baseUrl}/api/maintenance/assignments/${assignmentId}/updates`, {
          method: 'POST',
          headers: jsonHeaders(maint.cookie),
          body: JSON.stringify({ update_type: 'inspection', remarks: 'Drain grate blocked with silt.' }),
        })
      ).status,
      201
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/maintenance/assignments/${assignmentId}/updates`, {
          method: 'POST',
          headers: jsonHeaders(maint.cookie),
          body: JSON.stringify({ update_type: 'progress', remarks: 'Clearing silt and pumping standing water.' }),
        })
      ).status,
      201
    );

    const afterRepairEv = new FormData();
    afterRepairEv.append('evidence', new Blob([SAMPLE_PNG_BUFFER], { type: 'image/png' }), 'repaired.png');
    assert.equal(
      (
        await fetch(`${baseUrl}/api/reports/${citizenReportId}/evidence`, {
          method: 'POST',
          headers: { Cookie: maint.cookie, 'X-Requested-With': 'PothSheba-SPA' },
          body: afterRepairEv,
        })
      ).status,
      201
    );

    assert.equal(
      (
        await fetch(`${baseUrl}/api/maintenance/assignments/${assignmentId}/updates`, {
          method: 'POST',
          headers: jsonHeaders(maint.cookie),
          body: JSON.stringify({ update_type: 'resolution', remarks: 'Drainage restored; road cleared.' }),
        })
      ).status,
      201
    );

    // Return for rework -> re-submit -> verify resolved
    assert.equal(
      (
        await fetch(`${baseUrl}/api/authority/reports/${citizenReportId}/verify-resolution`, {
          method: 'POST',
          headers: jsonHeaders(municipal.cookie),
          body: JSON.stringify({
            decision: 'return_to_in_progress',
            remarks: 'Flush secondary catch basin before sign-off.',
          }),
        })
      ).status,
      200
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/maintenance/assignments/${assignmentId}/updates`, {
          method: 'POST',
          headers: jsonHeaders(maint.cookie),
          body: JSON.stringify({
            update_type: 'resolution',
            remarks: 'Secondary catch basin flushed and inspected.',
          }),
        })
      ).status,
      201
    );
    const resolveRes = await fetch(
      `${baseUrl}/api/authority/reports/${citizenReportId}/verify-resolution`,
      {
        method: 'POST',
        headers: jsonHeaders(municipal.cookie),
        body: JSON.stringify({
          decision: 'approve_resolved',
          remarks: 'Verified dry carriageway and intact drain cover.',
        }),
      }
    );
    assert.equal(resolveRes.status, 200);
    const resolvedDetail = (await resolveRes.json()) as {
      detail: { current_status: string; history: Array<{ new_status: string }> };
    };
    assert.equal(resolvedDetail.detail.current_status, 'resolved');
    assert.equal(resolvedDetail.detail.history.at(-1)?.new_status, 'resolved');

    // 9. FR27 Analytics & FR7 6-Role Dashboards reflect real DB records
    const analyticsRes = (await (
      await fetch(`${baseUrl}/api/analytics?category_id=cat_waterlogging`, {
        headers: { Cookie: adminCookie },
      })
    ).json()) as {
      analytics: {
        summary: { total_reports: number; resolved_reports: number; resolution_rate_percent: number };
        maintenance_workload: Array<{ user_id: string; verified_resolved_count: number; total_assignments: number }>;
      };
    };
    assert.equal(analyticsRes.analytics.summary.total_reports, 1);
    assert.equal(analyticsRes.analytics.summary.resolved_reports, 1);
    assert.equal(analyticsRes.analytics.summary.resolution_rate_percent, 100);
    const maintWorkload = analyticsRes.analytics.maintenance_workload.find(
      (w) => w.user_id === maint.userId
    );
    assert.equal(maintWorkload?.verified_resolved_count, 1);
    assert.equal(maintWorkload?.total_assignments, 1);

    const citizenDash = (await (
      await fetch(`${baseUrl}/api/dashboard/overview`, { headers: { Cookie: citizenCookie } })
    ).json()) as {
      overview: {
        kpis: Array<{ key: string; value: number }>;
        items: Array<{ report_id: string }>;
      };
    };
    assert.equal(citizenDash.overview.kpis.find((k) => k.key === 'my_resolved_reports')?.value, 1);
    assert.equal(
      citizenDash.overview.items.some((item) => item.report_id === trafficOwnId),
      false
    );

    // 10. Admin audit trail & immediate session invalidation on account suspension (FR3, FR28, Phase 8)
    const auditRes = await fetch(`${baseUrl}/api/admin/audit-history?report_id=${citizenReportId}`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(auditRes.status, 200);
    const auditBody = (await auditRes.json()) as { entries: Array<{ new_status: string }> };
    assert.ok(auditBody.entries.length >= 6);

    const suspendRes = await fetch(`${baseUrl}/api/admin/users/${citizenUser.user_id}`, {
      method: 'PATCH',
      headers: jsonHeaders(adminCookie),
      body: JSON.stringify({ account_status: 'suspended' }),
    });
    assert.equal(suspendRes.status, 200);

    // Suspended user's existing session is immediately invalidated
    assert.equal(
      (await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: citizenCookie } })).status,
      401
    );

    const suspendedLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ email: 'citizen9@pothsheba.bd', password: 'CitizenPass!2026' }),
    });
    assert.equal(suspendedLogin.status, 403);
    assert.equal(((await suspendedLogin.json()) as { code: string }).code, 'ACCOUNT_INACTIVE');
  } finally {
    await env.cleanup();
  }
});
