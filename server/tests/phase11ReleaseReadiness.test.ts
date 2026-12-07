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
  const cookiePart = setCookie
    .split(',')
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${name}=`));
  assert.ok(cookiePart, `Expected cookie ${name}`);
  return cookiePart.split(';')[0];
}

function jsonHeaders(cookie?: string) {
  return {
    'Content-Type': 'application/json',
    'X-Requested-With': 'PothSheba-SPA',
    ...(cookie ? { Cookie: cookie } : {}),
  };
}

test('Phase 11 Production Error Handling: malformed JSON returns 400 INVALID_JSON and unknown API routes return 404 JSON', async () => {
  const app = createApiApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', () => resolve());
    server.once('error', (err) => reject(err));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  try {
    const badJsonRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'PothSheba-SPA',
      },
      body: '{"email": "broken"',
    });
    assert.equal(badJsonRes.status, 400);
    const badJsonBody = (await badJsonRes.json()) as { code?: string };
    assert.equal(badJsonBody.code, 'INVALID_JSON');

    const notFoundRes = await fetch(`${baseUrl}/api/non-existent-endpoint`);
    assert.equal(notFoundRes.status, 404);
    const notFoundBody = (await notFoundRes.json()) as { error?: string };
    assert.equal(notFoundBody.error, 'API endpoint not found');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Phase 11 Capstone Demo Sequence: full 10-step dry run succeeds end-to-end against isolated SQLite DB', async () => {
  const dataRoot = path.join(process.cwd(), 'data');
  fs.mkdirSync(dataRoot, { recursive: true });
  const tempDir = fs.mkdtempSync(path.join(dataRoot, 'test-phase11-'));
  const uploadsDir = path.join(tempDir, 'uploads');

  const prevDbPath = process.env.DATABASE_PATH;
  const prevUploadsDir = process.env.UPLOADS_DIR;
  const prevSecret = process.env.SESSION_SECRET;
  const prevGeminiKey = process.env.GEMINI_API_KEY;

  process.env.DATABASE_PATH = path.join(tempDir, 'phase11-capstone.sqlite');
  process.env.UPLOADS_DIR = uploadsDir;
  process.env.SESSION_SECRET = 'pothsheba_phase11_capstone_demo_secret_0123456789';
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
    // Bootstrap Admin + provision Authority, Maintenance Team, IoT/Data Team + Citizen signup
    const bootRes = await fetch(`${baseUrl}/api/auth/bootstrap-admin`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({
        full_name: 'Capstone Admin',
        email: 'admin11@pothsheba.bd',
        phone: '+8801711000001',
        password: 'AdminPass!2026',
      }),
    });
    assert.equal(bootRes.status, 201);
    const adminCookie = extractCookiePair(bootRes);

    const createStaff = async (full_name: string, email: string, phone: string, role: string) => {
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
      const created = (await cRes.json()) as { user: { user_id: string } };
      const lRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify({ email, password: 'StaffPass!2026' }),
      });
      assert.equal(lRes.status, 200);
      return { userId: created.user.user_id, cookie: extractCookiePair(lRes) };
    };

    const authority = await createStaff(
      'Capstone Authority',
      'authority11@pothsheba.bd',
      '+8801711000002',
      'municipal_authority'
    );
    const maintenance = await createStaff(
      'Capstone Maintenance',
      'maint11@pothsheba.bd',
      '+8801711000003',
      'maintenance_team'
    );
    const iotTeam = await createStaff(
      'Capstone IoT Team',
      'iot11@pothsheba.bd',
      '+8801711000004',
      'iot_data_team'
    );

    const citizenSignup = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({
        full_name: 'Capstone Citizen',
        email: 'citizen11@pothsheba.bd',
        phone: '01711000005',
        password: 'CitizenPass!2026',
      }),
    });
    assert.equal(citizenSignup.status, 201);
    const citizenCookie = extractCookiePair(citizenSignup);

    // Step 1: Citizen reports a road problem (waterlogging at Mirpur-10) with evidence PNG
    const form = new FormData();
    form.set('title', 'Mirpur-10 Intersection Waterlogging');
    form.set('category_id', 'cat_waterlogging');
    form.set('description', 'Standing stormwater blocking lanes near Mirpur-10 roundabout.');
    form.set('area_name', 'Mirpur-10, Dhaka');
    form.set('address', 'Begum Rokeya Sarani, Mirpur-10');
    form.set('latitude', '23.80690');
    form.set('longitude', '90.36870');
    form.append('evidence', new Blob([SAMPLE_PNG_BUFFER], { type: 'image/png' }), 'mirpur.png');

    const repRes = await fetch(`${baseUrl}/api/reports`, {
      method: 'POST',
      headers: {
        Cookie: citizenCookie,
        'X-Requested-With': 'PothSheba-SPA',
      },
      body: form,
    });
    assert.equal(repRes.status, 201);
    const repData = (await repRes.json()) as {
      report: { report_id: string; current_status: string; evidence: unknown[] };
    };
    const reportId = repData.report.report_id;
    assert.equal(repData.report.current_status, 'submitted');
    assert.equal(repData.report.evidence.length, 1);

    // Step 9 early or in sequence: IoT/Data Team seeds simulated sensors & generates simulated telemetry
    const seedRes = await fetch(`${baseUrl}/api/iot/sensors/seed-simulated`, {
      method: 'POST',
      headers: jsonHeaders(iotTeam.cookie),
    });
    assert.equal(seedRes.status, 201);

    const simRes = await fetch(`${baseUrl}/api/iot/simulate`, {
      method: 'POST',
      headers: jsonHeaders(iotTeam.cookie),
      body: JSON.stringify({}),
    });
    assert.equal(simRes.status, 201);
    const simData = (await simRes.json()) as {
      readings: Array<{ telemetry_origin: string; is_simulated: boolean }>;
    };
    assert.ok(simData.readings.length > 0);
    assert.equal(simData.readings[0].is_simulated, true);
    assert.equal(simData.readings[0].telemetry_origin, 'SIMULATED');

    // Step 2: AI assesses the report (honest rule-based fallback when GEMINI_API_KEY is absent)
    const aiRes = await fetch(`${baseUrl}/api/ai/analyze`, {
      method: 'POST',
      headers: jsonHeaders(authority.cookie),
      body: JSON.stringify({ report_id: reportId }),
    });
    assert.equal(aiRes.status, 201);
    const aiData = (await aiRes.json()) as {
      analysis: {
        analysis_source: string;
        fallback_reason: string | null;
        severity_level: string;
        priority_score: number;
      };
    };
    assert.equal(aiData.analysis.analysis_source, 'rule_based_fallback');
    assert.equal(aiData.analysis.fallback_reason, 'GEMINI_API_KEY_UNAVAILABLE');
    assert.ok(aiData.analysis.priority_score > 0);

    // Step 3: Report appears on the Smart Map with real coords & AI severity
    const mapRes = await fetch(`${baseUrl}/api/map/reports`);
    assert.equal(mapRes.status, 200);
    const mapData = (await mapRes.json()) as {
      mappedReports: Array<{ report_id: string; latest_analysis: { severity_level: string } | null }>;
    };
    const pinned = mapData.mappedReports.find((r) => r.report_id === reportId);
    assert.ok(pinned, 'New report should appear on Smart Map');
    assert.ok(pinned.latest_analysis, 'Smart Map pin should reflect AI assessment');

    // Step 4: Municipal Authority reviews & validates report
    const validateRes = await fetch(`${baseUrl}/api/authority/reports/${reportId}/status`, {
      method: 'PATCH',
      headers: jsonHeaders(authority.cookie),
      body: JSON.stringify({
        status: 'validated',
        remarks: 'Verified waterlogging site at Mirpur-10.',
      }),
    });
    assert.equal(validateRes.status, 200);

    // Step 5: Municipal Authority assigns Maintenance Team
    const assignRes = await fetch(`${baseUrl}/api/maintenance/assignments`, {
      method: 'POST',
      headers: jsonHeaders(authority.cookie),
      body: JSON.stringify({
        report_id: reportId,
        assigned_to: maintenance.userId,
        due_date: '2026-12-20',
        remarks: 'Dispatch drainage clearance crew.',
      }),
    });
    assert.equal(assignRes.status, 201);
    const assignData = (await assignRes.json()) as { assignment: { assignment_id: string } };
    const assignmentId = assignData.assignment.assignment_id;

    // Step 6: Maintenance Team logs field progress & resolution update
    const progRes = await fetch(`${baseUrl}/api/maintenance/assignments/${assignmentId}/updates`, {
      method: 'POST',
      headers: jsonHeaders(maintenance.cookie),
      body: JSON.stringify({
        update_type: 'progress',
        remarks: 'Pumping standing water and clearing storm drain grate.',
      }),
    });
    assert.equal(progRes.status, 201);

    const resUpdate = await fetch(`${baseUrl}/api/maintenance/assignments/${assignmentId}/updates`, {
      method: 'POST',
      headers: jsonHeaders(maintenance.cookie),
      body: JSON.stringify({
        update_type: 'resolution',
        remarks: 'Road surface drained and reopened safely.',
      }),
    });
    assert.equal(resUpdate.status, 201);

    // Step 7: Authority verifies completion (approve_resolved)
    const verifyRes = await fetch(`${baseUrl}/api/authority/reports/${reportId}/verify-resolution`, {
      method: 'POST',
      headers: jsonHeaders(authority.cookie),
      body: JSON.stringify({
        decision: 'approve_resolved',
        remarks: 'Field clearance inspected and approved.',
      }),
    });
    assert.equal(verifyRes.status, 200);

    // Step 8: Dashboard & Analytics reflect updated resolved state
    const citizenDash = (await (
      await fetch(`${baseUrl}/api/dashboard/overview`, {
        headers: { Cookie: citizenCookie },
      })
    ).json()) as {
      overview: { kpis: Array<{ key: string; value: number }> };
    };
    assert.equal(
      citizenDash.overview.kpis.find((k) => k.key === 'my_resolved_reports')?.value,
      1
    );

    const analyticsRes = (await (
      await fetch(`${baseUrl}/api/analytics`, {
        headers: { Cookie: authority.cookie },
      })
    ).json()) as {
      analytics: {
        summary: { total_reports: number; resolved_reports: number; resolution_rate_percent: number };
      };
    };
    assert.equal(analyticsRes.analytics.summary.total_reports, 1);
    assert.equal(analyticsRes.analytics.summary.resolved_reports, 1);
    assert.equal(analyticsRes.analytics.summary.resolution_rate_percent, 100);

    // Step 10: Alert evaluation & inbox workflow
    const evalRes = await fetch(`${baseUrl}/api/alerts/evaluate`, {
      method: 'POST',
      headers: jsonHeaders(authority.cookie),
      body: JSON.stringify({ report_id: reportId }),
    });
    assert.equal(evalRes.status, 200);

    const alertsRes = (await (
      await fetch(`${baseUrl}/api/alerts`, {
        headers: { Cookie: authority.cookie },
      })
    ).json()) as {
      alerts: Array<{ alert_id: string }>;
    };
    assert.ok(alertsRes.alerts.length > 0, 'Authority inbox should contain workflow/threshold alerts');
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
