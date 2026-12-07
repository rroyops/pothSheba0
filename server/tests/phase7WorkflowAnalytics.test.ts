import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApiApp } from '../../server.ts';
import {
  getNextAssignmentStatus,
  isReportStatusTransitionPermitted,
  isValidDueDate,
  validateAssignmentInput,
  validateAuthorityReportUpdateInput,
  validateMaintenanceUpdateInput,
} from '../../shared/workflow.ts';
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

async function startIsolatedPhase7Server() {
  const dataRoot = path.join(process.cwd(), 'data');
  fs.mkdirSync(dataRoot, { recursive: true });
  const tempDir = fs.mkdtempSync(path.join(dataRoot, 'test-phase7-'));
  const uploadsDir = path.join(tempDir, 'uploads');

  const prevDbPath = process.env.DATABASE_PATH;
  const prevUploadsDir = process.env.UPLOADS_DIR;
  const prevSecret = process.env.SESSION_SECRET;
  const prevGemini = process.env.GEMINI_API_KEY;

  process.env.DATABASE_PATH = path.join(tempDir, 'phase7-test.sqlite');
  process.env.UPLOADS_DIR = uploadsDir;
  process.env.SESSION_SECRET = 'pothsheba_phase7_test_secret_0123456789';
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
    dbPath: process.env.DATABASE_PATH,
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

test('Phase 7 shared workflow validators & state transitions behave deterministically', () => {
  assert.equal(isValidDueDate('2026-12-31'), true);
  assert.equal(isValidDueDate('2026-02-30'), false);
  assert.equal(isValidDueDate('invalid-date'), false);

  assert.equal(
    validateAssignmentInput({
      report_id: 'PS-2026-123456',
      assigned_to: 'usr_maint1',
      due_date: '2026-12-31',
    }).valid,
    true
  );
  assert.equal(
    validateAssignmentInput({
      report_id: 'x',
      assigned_to: '',
      due_date: '2026-02-31',
    }).valid,
    false
  );

  assert.equal(
    validateMaintenanceUpdateInput({
      update_type: 'progress',
      remarks: 'Compacted gravel base',
    }).valid,
    true
  );
  assert.equal(
    validateMaintenanceUpdateInput({
      update_type: 'invalid_type',
      remarks: 'ok',
    }).valid,
    false
  );

  assert.equal(
    validateAuthorityReportUpdateInput({
      title: 'Updated intersection title',
      remarks: 'Verified intersection corridor',
    }).valid,
    true
  );
  assert.equal(
    validateAuthorityReportUpdateInput({
      title: 'Abc',
      remarks: 'x',
    }).valid,
    false
  );

  assert.equal(getNextAssignmentStatus('pending', 'inspection'), 'accepted');
  assert.equal(getNextAssignmentStatus('accepted', 'progress'), 'in_progress');
  assert.equal(getNextAssignmentStatus('in_progress', 'resolution'), 'completed');

  const blockedResolve = isReportStatusTransitionPermitted({
    currentStatus: 'under_review',
    nextStatus: 'resolved',
    hasCompletedAssignment: false,
  });
  assert.equal(blockedResolve.allowed, false);
  assert.equal(blockedResolve.code, 'COMPLETION_VERIFICATION_REQUIRED');

  const permittedResolve = isReportStatusTransitionPermitted({
    currentStatus: 'in_progress',
    nextStatus: 'resolved',
    hasCompletedAssignment: true,
  });
  assert.equal(permittedResolve.allowed, true);
});

test('Phase 7 End-to-End: FR9-FR10, FR24-FR28 Authority Review, Maintenance, Verification, Analytics & Admin Governance', async (t) => {
  const srv = await startIsolatedPhase7Server();
  t.after(async () => {
    await srv.cleanup();
  });

  // 1. Bootstrap Admin
  const adminRes = await fetch(`${srv.baseUrl}/api/auth/bootstrap-admin`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({
      full_name: 'Phase7 Admin',
      email: 'admin.p7@pothsheba.bd',
      phone: '+8801711000701',
      password: 'Password123!',
    }),
  });
  assert.equal(adminRes.status, 201);
  const adminCookie = extractCookieValue(adminRes);

  // 2. Provision Municipal Authority, Traffic & Safety, two Maintenance Teams, and IoT user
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
    assert.equal(res.status, 201, `Failed creating ${role}`);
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
    'Dhaka Municipal Officer',
    'municipal.p7@pothsheba.bd',
    '+8801711000702',
    'municipal_authority'
  );
  const traffic = await createStakeholder(
    'Traffic Safety Inspector',
    'traffic.p7@pothsheba.bd',
    '+8801711000703',
    'traffic_safety'
  );
  const maintA = await createStakeholder(
    'Maintenance Crew Alpha',
    'maint.alpha@pothsheba.bd',
    '+8801711000704',
    'maintenance_team'
  );
  const maintB = await createStakeholder(
    'Maintenance Crew Beta',
    'maint.beta@pothsheba.bd',
    '+8801711000705',
    'maintenance_team'
  );

  // Register Citizen via public signup
  const citizenSignup = await fetch(`${srv.baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({
      full_name: 'Nadia Rahman Citizen',
      email: 'citizen.p7@pothsheba.bd',
      phone: '+8801711000706',
      password: 'Password123!',
    }),
  });
  assert.equal(citizenSignup.status, 201);
  const citizenCookie = extractCookieValue(citizenSignup);

  // 3. Citizen submits two reports
  const submitReport = async (payload: Record<string, string>) => {
    const form = new FormData();
    for (const [k, v] of Object.entries(payload)) {
      form.append(k, v);
    }
    const res = await fetch(`${srv.baseUrl}/api/reports`, {
      method: 'POST',
      headers: { Cookie: citizenCookie, 'X-Requested-With': 'PothSheba-SPA' },
      body: form,
    });
    assert.equal(res.status, 201);
    const body = (await res.json()) as { report: { report_id: string } };
    return body.report.report_id;
  };

  const report1Id = await submitReport({
    title: 'Severe waterlogging at Farmgate underpass',
    description: 'Storm drain is blocked causing knee-deep water during rain.',
    category_id: 'cat_waterlogging',
    latitude: '23.7561',
    longitude: '90.3872',
    address: 'Kazi Nazrul Islam Ave, Farmgate',
    area_name: 'Farmgate, Dhaka',
  });

  const report2Id = await submitReport({
    title: 'Collapsed road shoulder near Agrabad',
    description: 'Deep edge collapse posing truck rollover hazard.',
    category_id: 'cat_hazard',
    latitude: '22.3237',
    longitude: '91.8123',
    address: 'Sheikh Mujib Road, Agrabad',
    area_name: 'Agrabad, Chattogram',
  });

  // 4. FR9 & FR10 Authority Review RBAC & Privacy Guard
  const citizenDeniedAuthority = await fetch(`${srv.baseUrl}/api/authority/reports`, {
    headers: jsonHeaders(citizenCookie),
  });
  assert.equal(citizenDeniedAuthority.status, 403);

  const trafficInspectRes = await fetch(`${srv.baseUrl}/api/authority/reports`, {
    headers: jsonHeaders(traffic.cookie),
  });
  assert.equal(trafficInspectRes.status, 200);
  const trafficList = (await trafficInspectRes.json()) as {
    reports: Array<{
      report_id: string;
      reporter: Record<string, unknown>;
    }>;
  };
  assert.equal(trafficList.reports.length, 2);
  // Ensure reporter contact info is omitted
  assert.equal(trafficList.reports[0].reporter.email, undefined);
  assert.equal(trafficList.reports[0].reporter.phone, undefined);
  assert.equal(trafficList.reports[0].reporter.user_id, undefined);

  // Traffic & Safety cannot mutate report details or assign maintenance (403)
  const trafficMutateDenied = await fetch(`${srv.baseUrl}/api/authority/reports/${report1Id}`, {
    method: 'PATCH',
    headers: jsonHeaders(traffic.cookie),
    body: JSON.stringify({
      title: 'Traffic attempted edit',
      remarks: 'Unauthorized mutation test',
    }),
  });
  assert.equal(trafficMutateDenied.status, 403);

  // Municipal Authority edits details via FR10 & updates status to under_review
  const fr10UpdateRes = await fetch(`${srv.baseUrl}/api/authority/reports/${report1Id}`, {
    method: 'PATCH',
    headers: jsonHeaders(municipal.cookie),
    body: JSON.stringify({
      title: 'Severe waterlogging at Farmgate underpass (Eastbound)',
      area_name: 'Farmgate, Dhaka',
      remarks: 'Clarified eastbound lane corridor after field dispatch check',
    }),
  });
  assert.equal(fr10UpdateRes.status, 200);
  const fr10Detail = (await fr10UpdateRes.json()) as {
    detail: { title: string; history: Array<{ remarks: string }> };
  };
  assert.equal(fr10Detail.detail.title, 'Severe waterlogging at Farmgate underpass (Eastbound)');
  assert.ok(fr10Detail.detail.history.some((h) => h.remarks.includes('[FR10 Update:')));

  // Guard FR26: Cannot set status to resolved directly before completed maintenance verification
  const directResolveBlocked = await fetch(
    `${srv.baseUrl}/api/authority/reports/${report1Id}/status`,
    {
      method: 'PATCH',
      headers: jsonHeaders(municipal.cookie),
      body: JSON.stringify({
        status: 'resolved',
        remarks: 'Skipping maintenance verification check',
      }),
    }
  );
  assert.equal(directResolveBlocked.status, 409);

  // 5. FR24 Maintenance Team listing & assignment
  const teamsRes = await fetch(`${srv.baseUrl}/api/maintenance/teams`, {
    headers: jsonHeaders(municipal.cookie),
  });
  assert.equal(teamsRes.status, 200);
  const teamsBody = (await teamsRes.json()) as {
    teams: Array<{ user_id: string }>;
  };
  assert.equal(teamsBody.teams.length, 2);

  // Assign report1 to Maint A
  const assignRes = await fetch(`${srv.baseUrl}/api/maintenance/assignments`, {
    method: 'POST',
    headers: jsonHeaders(municipal.cookie),
    body: JSON.stringify({
      report_id: report1Id,
      assigned_to: maintA.userId,
      due_date: '2026-12-30',
      remarks: 'Clear underpass catch basins and pump standing water.',
    }),
  });
  assert.equal(assignRes.status, 201);
  const assignBody = (await assignRes.json()) as {
    assignment: { assignment_id: string; assignment_status: string };
  };
  const assignment1Id = assignBody.assignment.assignment_id;
  assert.equal(assignBody.assignment.assignment_status, 'pending');

  // Prevent duplicate active assignment for the same report (409)
  const dupAssignRes = await fetch(`${srv.baseUrl}/api/maintenance/assignments`, {
    method: 'POST',
    headers: jsonHeaders(municipal.cookie),
    body: JSON.stringify({
      report_id: report1Id,
      assigned_to: maintB.userId,
      due_date: '2026-12-31',
    }),
  });
  assert.equal(dupAssignRes.status, 409);

  // Reject assigning non-maintenance role (citizen)
  const nonMaintAssignRes = await fetch(`${srv.baseUrl}/api/maintenance/assignments`, {
    method: 'POST',
    headers: jsonHeaders(municipal.cookie),
    body: JSON.stringify({
      report_id: report2Id,
      assigned_to: traffic.userId,
      due_date: '2026-12-31',
    }),
  });
  assert.equal(nonMaintAssignRes.status, 400);

  // Check Maint A received assignment alert
  const maintAAlertsRes = await fetch(`${srv.baseUrl}/api/alerts`, {
    headers: jsonHeaders(maintA.cookie),
  });
  assert.equal(maintAAlertsRes.status, 200);
  const maintAAlertsBody = (await maintAAlertsRes.json()) as {
    alerts: Array<{ alert_id: string; workflow_event: string | null; is_read: boolean }>;
    unreadCount: number;
  };
  assert.ok(maintAAlertsBody.unreadCount >= 1);
  assert.ok(maintAAlertsBody.alerts.some((a) => a.workflow_event === 'assignment_created'));

  // 6. FR25 Maintenance Queue Scoping & Field Updates
  // Maint B must see 0 tasks; Maint A sees 1 task
  const maintBQueueRes = await fetch(`${srv.baseUrl}/api/maintenance/assignments`, {
    headers: jsonHeaders(maintB.cookie),
  });
  assert.equal(maintBQueueRes.status, 200);
  const maintBQueueBody = (await maintBQueueRes.json()) as { assignments: unknown[] };
  assert.equal(maintBQueueBody.assignments.length, 0);

  // Maint B cannot update Maint A's assignment (403)
  const maintBUpdateDenied = await fetch(
    `${srv.baseUrl}/api/maintenance/assignments/${assignment1Id}/updates`,
    {
      method: 'POST',
      headers: jsonHeaders(maintB.cookie),
      body: JSON.stringify({
        update_type: 'inspection',
        remarks: 'Cross-team tamper attempt',
      }),
    }
  );
  assert.equal(maintBUpdateDenied.status, 403);

  // Maint A inspects -> progress -> attaches field evidence -> submits completion request
  const inspRes = await fetch(
    `${srv.baseUrl}/api/maintenance/assignments/${assignment1Id}/updates`,
    {
      method: 'POST',
      headers: jsonHeaders(maintA.cookie),
      body: JSON.stringify({
        update_type: 'inspection',
        remarks: 'Site inspected; silt buildup confirmed inside storm grate.',
      }),
    }
  );
  assert.equal(inspRes.status, 201);
  const inspBody = (await inspRes.json()) as { assignment: { assignment_status: string } };
  assert.equal(inspBody.assignment.assignment_status, 'accepted');

  const progRes = await fetch(
    `${srv.baseUrl}/api/maintenance/assignments/${assignment1Id}/updates`,
    {
      method: 'POST',
      headers: jsonHeaders(maintA.cookie),
      body: JSON.stringify({
        update_type: 'progress',
        remarks: 'Deployed suction pump and cleared 80% of drainage line.',
      }),
    }
  );
  assert.equal(progRes.status, 201);
  const progBody = (await progRes.json()) as {
    assignment: { assignment_status: string; report: { current_status: string } };
  };
  assert.equal(progBody.assignment.assignment_status, 'in_progress');
  assert.equal(progBody.assignment.report.current_status, 'in_progress');

  // Attach field evidence PNG as Maint A
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
  const evForm = new FormData();
  evForm.append('evidence', new Blob([pngMagic], { type: 'image/png' }), 'after-repair.png');
  const maintEvidenceRes = await fetch(`${srv.baseUrl}/api/reports/${report1Id}/evidence`, {
    method: 'POST',
    headers: { Cookie: maintA.cookie, 'X-Requested-With': 'PothSheba-SPA' },
    body: evForm,
  });
  assert.equal(maintEvidenceRes.status, 201);

  // Submit completion request (FR26) -> assignment_status='completed', report stays 'in_progress' until verified
  const compReqRes = await fetch(
    `${srv.baseUrl}/api/maintenance/assignments/${assignment1Id}/updates`,
    {
      method: 'POST',
      headers: jsonHeaders(maintA.cookie),
      body: JSON.stringify({
        update_type: 'resolution',
        remarks: 'Drainage fully cleared and road dry; ready for verification.',
      }),
    }
  );
  assert.equal(compReqRes.status, 201);
  const compReqBody = (await compReqRes.json()) as {
    assignment: { assignment_status: string; report: { current_status: string } };
  };
  assert.equal(compReqBody.assignment.assignment_status, 'completed');
  assert.equal(compReqBody.assignment.report.current_status, 'in_progress');

  // Check citizen and traffic cannot verify resolution (403)
  const citizenVerifyDenied = await fetch(
    `${srv.baseUrl}/api/authority/reports/${report1Id}/verify-resolution`,
    {
      method: 'POST',
      headers: jsonHeaders(citizenCookie),
      body: JSON.stringify({
        decision: 'approve_resolved',
        remarks: 'Citizen cannot self-approve',
      }),
    }
  );
  assert.equal(citizenVerifyDenied.status, 403);

  // 7. FR26 Authority Return-to-In-Progress Rework -> Re-submit -> Verify & Approve Resolved
  const reworkRes = await fetch(
    `${srv.baseUrl}/api/authority/reports/${report1Id}/verify-resolution`,
    {
      method: 'POST',
      headers: jsonHeaders(municipal.cookie),
      body: JSON.stringify({
        decision: 'return_to_in_progress',
        remarks: 'Replace missing manhole grate cover before final closure.',
      }),
    }
  );
  assert.equal(reworkRes.status, 200);
  const reworkDetail = (await reworkRes.json()) as {
    detail: { current_status: string; assignments: Array<{ assignment_status: string }> };
  };
  assert.equal(reworkDetail.detail.current_status, 'in_progress');
  assert.equal(reworkDetail.detail.assignments[0].assignment_status, 'in_progress');

  // Maint A re-submits completion
  const reCompRes = await fetch(
    `${srv.baseUrl}/api/maintenance/assignments/${assignment1Id}/updates`,
    {
      method: 'POST',
      headers: jsonHeaders(maintA.cookie),
      body: JSON.stringify({
        update_type: 'resolution',
        remarks: 'Installed heavy-duty cast iron grate and re-tested runoff.',
      }),
    }
  );
  assert.equal(reCompRes.status, 201);

  // Municipal Authority approves final resolution
  const approveRes = await fetch(
    `${srv.baseUrl}/api/authority/reports/${report1Id}/verify-resolution`,
    {
      method: 'POST',
      headers: jsonHeaders(municipal.cookie),
      body: JSON.stringify({
        decision: 'approve_resolved',
        remarks: 'Verified replacement grate and dry carriageway.',
      }),
    }
  );
  assert.equal(approveRes.status, 200);
  const approveBody = (await approveRes.json()) as {
    detail: { current_status: string; history: Array<{ new_status: string; remarks: string }> };
  };
  assert.equal(approveBody.detail.current_status, 'resolved');
  assert.ok(
    approveBody.detail.history.some(
      (h) => h.new_status === 'resolved' && h.remarks.includes('Resolution Verified')
    )
  );

  // Verify mark read/unread preserves existing FR22 behavior
  const firstAlertId = maintAAlertsBody.alerts[0].alert_id;
  const markReadRes = await fetch(`${srv.baseUrl}/api/alerts/${firstAlertId}/read`, {
    method: 'PATCH',
    headers: jsonHeaders(maintA.cookie),
    body: JSON.stringify({ is_read: true }),
  });
  assert.equal(markReadRes.status, 200);

  // 8. FR27 Analytics Aggregations & Filtering
  const citizenAnalyticsDenied = await fetch(`${srv.baseUrl}/api/analytics`, {
    headers: jsonHeaders(citizenCookie),
  });
  assert.equal(citizenAnalyticsDenied.status, 403);

  const analyticsRes = await fetch(`${srv.baseUrl}/api/analytics`, {
    headers: jsonHeaders(traffic.cookie),
  });
  assert.equal(analyticsRes.status, 200);
  const analyticsBody = (await analyticsRes.json()) as {
    analytics: {
      summary: {
        total_reports: number;
        resolved_reports: number;
        open_reports: number;
        resolution_rate_percent: number;
      };
      maintenance_workload: Array<{
        user_id: string;
        verified_resolved_count: number;
        total_assignments: number;
      }>;
      trends_over_time: Array<{ date: string; submitted_count: number; resolved_count: number }>;
    };
  };
  assert.equal(analyticsBody.analytics.summary.total_reports, 2);
  assert.equal(analyticsBody.analytics.summary.resolved_reports, 1);
  assert.equal(analyticsBody.analytics.summary.open_reports, 1);
  assert.equal(analyticsBody.analytics.summary.resolution_rate_percent, 50);

  const maintAWorkload = analyticsBody.analytics.maintenance_workload.find(
    (w) => w.user_id === maintA.userId
  );
  assert.ok(maintAWorkload);
  assert.equal(maintAWorkload.verified_resolved_count, 1);
  assert.equal(maintAWorkload.total_assignments, 1);

  // Analytics filter yielding zero results
  const emptyAnalyticsRes = await fetch(
    `${srv.baseUrl}/api/analytics?area=${encodeURIComponent('Nonexistent Area XYZ')}`,
    { headers: jsonHeaders(municipal.cookie) }
  );
  assert.equal(emptyAnalyticsRes.status, 200);
  const emptyAnalyticsBody = (await emptyAnalyticsRes.json()) as {
    analytics: { summary: { total_reports: number } };
  };
  assert.equal(emptyAnalyticsBody.analytics.summary.total_reports, 0);

  // 9. FR28 Administrative Audit History & Account Governance
  const municipalAuditDenied = await fetch(`${srv.baseUrl}/api/admin/audit-history`, {
    headers: jsonHeaders(municipal.cookie),
  });
  assert.equal(municipalAuditDenied.status, 403);

  const adminAuditRes = await fetch(
    `${srv.baseUrl}/api/admin/audit-history?report_id=${encodeURIComponent(report1Id)}`,
    { headers: jsonHeaders(adminCookie) }
  );
  assert.equal(adminAuditRes.status, 200);
  const adminAuditBody = (await adminAuditRes.json()) as {
    entries: Array<{ report_id: string; new_status: string }>;
    summary: { total_history_records: number; active_users_count: number };
  };
  assert.ok(adminAuditBody.entries.length >= 6);
  assert.ok(adminAuditBody.entries.every((e) => e.report_id === report1Id));
  assert.ok(adminAuditBody.summary.total_history_records >= 7);

  // Admin suspends Maint B -> Maint B login rejected (403 ACCOUNT_INACTIVE)
  const suspendRes = await fetch(`${srv.baseUrl}/api/admin/users/${maintB.userId}`, {
    method: 'PATCH',
    headers: jsonHeaders(adminCookie),
    body: JSON.stringify({ account_status: 'suspended' }),
  });
  assert.equal(suspendRes.status, 200);

  const suspendedLoginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({ email: 'maint.beta@pothsheba.bd', password: 'Password123!' }),
  });
  assert.equal(suspendedLoginRes.status, 403);
});

test('FR27 Analytics regression: maintenance_workload filters and trends_over_time resolution dates without duplicates', async (t) => {
  const srv = await startIsolatedPhase7Server();
  t.after(async () => {
    await srv.cleanup();
  });

  // 1. Bootstrap admin & provision municipal authority, 2 maintenance teams, and 1 citizen
  const adminRes = await fetch(`${srv.baseUrl}/api/auth/bootstrap-admin`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({
      full_name: 'Analytics Admin',
      email: 'admin.fr27@pothsheba.bd',
      phone: '+8801712000801',
      password: 'Password123!',
    }),
  });
  assert.equal(adminRes.status, 201);
  const adminCookie = extractCookieValue(adminRes);

  const createUser = async (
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
    return { userId: body.user.user_id, cookie: extractCookieValue(loginRes) };
  };

  const municipal = await createUser(
    'Municipal Reviewer',
    'municipal.fr27@pothsheba.bd',
    '+8801712000802',
    'municipal_authority'
  );
  const crewAlpha = await createUser(
    'Crew Alpha',
    'alpha.fr27@pothsheba.bd',
    '+8801712000803',
    'maintenance_team'
  );
  const crewBeta = await createUser(
    'Crew Beta',
    'beta.fr27@pothsheba.bd',
    '+8801712000804',
    'maintenance_team'
  );

  const citizenRes = await fetch(`${srv.baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({
      full_name: 'Citizen Reporter',
      email: 'citizen.fr27@pothsheba.bd',
      phone: '+8801712000805',
      password: 'Password123!',
    }),
  });
  assert.equal(citizenRes.status, 201);
  const citizenCookie = extractCookieValue(citizenRes);

  const submitReport = async (payload: Record<string, string>) => {
    const form = new FormData();
    for (const [k, v] of Object.entries(payload)) form.append(k, v);
    const res = await fetch(`${srv.baseUrl}/api/reports`, {
      method: 'POST',
      headers: { Cookie: citizenCookie, 'X-Requested-With': 'PothSheba-SPA' },
      body: form,
    });
    assert.equal(res.status, 201);
    const body = (await res.json()) as { report: { report_id: string } };
    return body.report.report_id;
  };

  // R1: Mirpur waterlogging -> Crew Alpha -> resolved (reworked once -> two resolved history records)
  const r1Id = await submitReport({
    title: 'Mirpur Road waterlogging near Section 10',
    description: 'Deep standing water across northbound carriageway.',
    category_id: 'cat_waterlogging',
    latitude: '23.8069',
    longitude: '90.3687',
    address: 'Begum Rokeya Ave, Mirpur 10',
    area_name: 'Mirpur, Dhaka',
  });

  // R2: Mirpur pothole -> Crew Alpha -> in_progress
  const r2Id = await submitReport({
    title: 'Large pothole near Mirpur 11 bus bay',
    description: 'Asphalt crater disrupting commuter buses.',
    category_id: 'cat_pothole',
    latitude: '23.8185',
    longitude: '90.3654',
    address: 'Mirpur 11 Main Road',
    area_name: 'Mirpur, Dhaka',
  });

  // R3: Agrabad hazard -> Crew Beta -> resolved
  const r3Id = await submitReport({
    title: 'Exposed manhole hazard in Agrabad',
    description: 'Missing storm drain cover on commercial avenue.',
    category_id: 'cat_hazard',
    latitude: '22.3237',
    longitude: '91.8123',
    address: 'Sheikh Mujib Road, Agrabad',
    area_name: 'Agrabad, Chattogram',
  });

  // R4: Uttara pothole -> Crew Beta -> assigned (pending), also had a past resolved entry before reopen
  const r4Id = await submitReport({
    title: 'Pothole cluster at Uttara Sector 7',
    description: 'Repeated surface breakdown at sector junction.',
    category_id: 'cat_pothole',
    latitude: '23.8697',
    longitude: '90.3982',
    address: 'Road 12, Sector 7, Uttara',
    area_name: 'Uttara, Dhaka',
  });

  const assignTeam = async (reportId: string, assignedTo: string) => {
    const res = await fetch(`${srv.baseUrl}/api/maintenance/assignments`, {
      method: 'POST',
      headers: jsonHeaders(municipal.cookie),
      body: JSON.stringify({
        report_id: reportId,
        assigned_to: assignedTo,
        due_date: '2026-12-31',
      }),
    });
    assert.equal(res.status, 201);
    const body = (await res.json()) as { assignment: { assignment_id: string } };
    return body.assignment.assignment_id;
  };

  const a1Id = await assignTeam(r1Id, crewAlpha.userId);
  const a2Id = await assignTeam(r2Id, crewAlpha.userId);
  const a3Id = await assignTeam(r3Id, crewBeta.userId);
  await assignTeam(r4Id, crewBeta.userId);

  const postMaintUpdate = async (
    assignmentId: string,
    cookie: string,
    updateType: 'inspection' | 'progress' | 'resolution',
    remarks: string
  ) => {
    const res = await fetch(
      `${srv.baseUrl}/api/maintenance/assignments/${assignmentId}/updates`,
      {
        method: 'POST',
        headers: jsonHeaders(cookie),
        body: JSON.stringify({ update_type: updateType, remarks }),
      }
    );
    assert.equal(res.status, 201);
  };

  // Complete + verify R1 once, return to in_progress, re-complete + verify R1 a second time (2 resolved history records)
  await postMaintUpdate(a1Id, crewAlpha.cookie, 'inspection', 'Inspected Mirpur drain.');
  await postMaintUpdate(a1Id, crewAlpha.cookie, 'progress', 'Pumped standing water.');
  await postMaintUpdate(a1Id, crewAlpha.cookie, 'resolution', 'Initial drain clearing finished.');
  const r1Verify1 = await fetch(`${srv.baseUrl}/api/authority/reports/${r1Id}/verify-resolution`, {
    method: 'POST',
    headers: jsonHeaders(municipal.cookie),
    body: JSON.stringify({ decision: 'approve_resolved', remarks: 'Initial approval' }),
  });
  assert.equal(r1Verify1.status, 200);

  // Move R2 to in_progress
  await postMaintUpdate(a2Id, crewAlpha.cookie, 'inspection', 'Inspected Mirpur pothole.');
  await postMaintUpdate(a2Id, crewAlpha.cookie, 'progress', 'Milling damaged asphalt.');

  // Complete + verify R3
  await postMaintUpdate(a3Id, crewBeta.cookie, 'inspection', 'Inspected Agrabad manhole.');
  await postMaintUpdate(a3Id, crewBeta.cookie, 'progress', 'Installed steel frame.');
  await postMaintUpdate(a3Id, crewBeta.cookie, 'resolution', 'Replaced cover.');
  const r3Verify = await fetch(`${srv.baseUrl}/api/authority/reports/${r3Id}/verify-resolution`, {
    method: 'POST',
    headers: jsonHeaders(municipal.cookie),
    body: JSON.stringify({ decision: 'approve_resolved', remarks: 'Verified Agrabad cover' }),
  });
  assert.equal(r3Verify.status, 200);

  // Set deterministic multi-day submission dates and multi-history resolution dates directly in DB
  const db = createDatabaseConnection(srv.dbPath);
  try {
    await db.transaction(async (tx) => {
      await tx.run(`UPDATE problem_reports SET submitted_at = ? WHERE report_id = ?`, '2026-04-01T08:00:00.000Z', r1Id);
      await tx.run(`UPDATE problem_reports SET submitted_at = ? WHERE report_id = ?`, '2026-04-01T12:00:00.000Z', r2Id);
      await tx.run(`UPDATE problem_reports SET submitted_at = ? WHERE report_id = ?`, '2026-04-10T09:00:00.000Z', r3Id);
      await tx.run(`UPDATE problem_reports SET submitted_at = ? WHERE report_id = ?`, '2026-04-10T15:00:00.000Z', r4Id);

      // Adjust R1's first resolved entry to 2026-04-04, then add a reopen + second resolved entry on 2026-04-06
      await tx.run(
        `UPDATE report_history SET changed_at = '2026-04-04T11:00:00.000Z'
         WHERE report_id = ? AND new_status = 'resolved'`,
        r1Id
      );
      await tx.run(
        `INSERT INTO report_history (history_id, report_id, changed_by, previous_status, new_status, remarks, changed_at)
         VALUES (?, ?, ?, 'resolved', 'in_progress', 'Reopened for kerb seal inspection', '2026-04-05T09:00:00.000Z')`,
        'hist_r1_reopen',
        r1Id,
        municipal.userId
      );
      await tx.run(
        `INSERT INTO report_history (history_id, report_id, changed_by, previous_status, new_status, remarks, changed_at)
         VALUES (?, ?, ?, 'in_progress', 'resolved', 'Final verification after kerb seal', '2026-04-06T16:30:00.000Z')`,
        'hist_r1_resolved_final',
        r1Id,
        municipal.userId
      );

      // R3 resolved on 2026-04-12 (different day from 2026-04-10 submission)
      await tx.run(
        `UPDATE report_history SET changed_at = '2026-04-12T10:15:00.000Z'
         WHERE report_id = ? AND new_status = 'resolved'`,
        r3Id
      );

      // R4 has a stale resolved history row on 2026-04-11, even though current_status remains 'assigned'
      await tx.run(
        `INSERT INTO report_history (history_id, report_id, changed_by, previous_status, new_status, remarks, changed_at)
         VALUES (?, ?, ?, 'in_progress', 'resolved', 'Erroneous early closure before reopen', '2026-04-11T14:00:00.000Z')`,
        'hist_r4_stale_resolved',
        r4Id,
        municipal.userId
      );
    });
  } finally {
    await db.close();
  }

  type AnalyticsPayload = {
    analytics: {
      summary: { total_reports: number; resolved_reports: number };
      maintenance_workload: Array<{
        user_id: string;
        pending_count: number;
        accepted_count: number;
        in_progress_count: number;
        completed_count: number;
        verified_resolved_count: number;
        total_assignments: number;
      }>;
      trends_over_time: Array<{ date: string; submitted_count: number; resolved_count: number }>;
    };
  };

  const fetchAnalytics = async (query = '') => {
    const res = await fetch(`${srv.baseUrl}/api/analytics${query}`, {
      headers: jsonHeaders(municipal.cookie),
    });
    assert.equal(res.status, 200);
    return (await res.json()) as AnalyticsPayload;
  };

  // 2. Verify trends_over_time on unfiltered dataset
  const unfiltered = await fetchAnalytics();
  assert.equal(unfiltered.analytics.summary.total_reports, 4);
  assert.equal(unfiltered.analytics.summary.resolved_reports, 2);

  const trendByDate = new Map(
    unfiltered.analytics.trends_over_time.map((pt) => [pt.date, pt])
  );
  // Resolved reports must NOT be counted under submission dates
  assert.deepEqual(trendByDate.get('2026-04-01'), {
    date: '2026-04-01',
    submitted_count: 2,
    resolved_count: 0,
  });
  assert.deepEqual(trendByDate.get('2026-04-10'), {
    date: '2026-04-10',
    submitted_count: 2,
    resolved_count: 0,
  });
  // Superseded R1 resolution date (2026-04-04) and non-resolved R4 stale history date (2026-04-11) must NOT count
  assert.equal(trendByDate.get('2026-04-04'), undefined);
  assert.equal(trendByDate.get('2026-04-11'), undefined);
  // Actual latest resolution dates from report_history
  assert.deepEqual(trendByDate.get('2026-04-06'), {
    date: '2026-04-06',
    submitted_count: 0,
    resolved_count: 1,
  });
  assert.deepEqual(trendByDate.get('2026-04-12'), {
    date: '2026-04-12',
    submitted_count: 0,
    resolved_count: 1,
  });

  const totalSubmittedInTrends = unfiltered.analytics.trends_over_time.reduce(
    (acc, pt) => acc + pt.submitted_count,
    0
  );
  const totalResolvedInTrends = unfiltered.analytics.trends_over_time.reduce(
    (acc, pt) => acc + pt.resolved_count,
    0
  );
  assert.equal(totalSubmittedInTrends, 4);
  assert.equal(totalResolvedInTrends, 2);

  const workloadFor = (payload: AnalyticsPayload, userId: string) => {
    const row = payload.analytics.maintenance_workload.find((w) => w.user_id === userId);
    assert.ok(row, `Expected maintenance_workload row for ${userId}`);
    return row;
  };

  // Unfiltered maintenance_workload baseline
  assert.equal(workloadFor(unfiltered, crewAlpha.userId).total_assignments, 2);
  assert.equal(workloadFor(unfiltered, crewAlpha.userId).verified_resolved_count, 1);
  assert.equal(workloadFor(unfiltered, crewAlpha.userId).in_progress_count, 1);
  assert.equal(workloadFor(unfiltered, crewBeta.userId).total_assignments, 2);
  assert.equal(workloadFor(unfiltered, crewBeta.userId).verified_resolved_count, 1);
  assert.equal(workloadFor(unfiltered, crewBeta.userId).pending_count, 1);

  // 3. Verify maintenance_workload respects date_from & date_to
  const lateDateOnly = await fetchAnalytics('?date_from=2026-04-05&date_to=2026-04-15');
  assert.equal(lateDateOnly.analytics.summary.total_reports, 2);
  assert.equal(workloadFor(lateDateOnly, crewAlpha.userId).total_assignments, 0);
  assert.equal(workloadFor(lateDateOnly, crewAlpha.userId).verified_resolved_count, 0);
  assert.equal(workloadFor(lateDateOnly, crewBeta.userId).total_assignments, 2);
  assert.equal(workloadFor(lateDateOnly, crewBeta.userId).verified_resolved_count, 1);
  assert.equal(workloadFor(lateDateOnly, crewBeta.userId).pending_count, 1);

  const earlyDateOnly = await fetchAnalytics('?date_from=2026-04-01&date_to=2026-04-02');
  assert.equal(earlyDateOnly.analytics.summary.total_reports, 2);
  assert.equal(workloadFor(earlyDateOnly, crewAlpha.userId).total_assignments, 2);
  assert.equal(workloadFor(earlyDateOnly, crewBeta.userId).total_assignments, 0);

  // 4. Verify maintenance_workload respects category_id filter
  const potholeOnly = await fetchAnalytics('?category_id=cat_pothole');
  assert.equal(potholeOnly.analytics.summary.total_reports, 2);
  assert.equal(workloadFor(potholeOnly, crewAlpha.userId).total_assignments, 1);
  assert.equal(workloadFor(potholeOnly, crewAlpha.userId).in_progress_count, 1);
  assert.equal(workloadFor(potholeOnly, crewAlpha.userId).verified_resolved_count, 0);
  assert.equal(workloadFor(potholeOnly, crewBeta.userId).total_assignments, 1);
  assert.equal(workloadFor(potholeOnly, crewBeta.userId).pending_count, 1);
  assert.equal(workloadFor(potholeOnly, crewBeta.userId).verified_resolved_count, 0);

  // 5. Verify maintenance_workload respects status filter
  const inProgressOnly = await fetchAnalytics('?status=in_progress');
  assert.equal(inProgressOnly.analytics.summary.total_reports, 1);
  assert.equal(workloadFor(inProgressOnly, crewAlpha.userId).total_assignments, 1);
  assert.equal(workloadFor(inProgressOnly, crewAlpha.userId).in_progress_count, 1);
  assert.equal(workloadFor(inProgressOnly, crewBeta.userId).total_assignments, 0);

  // 6. Verify maintenance_workload respects area filter (including zero-match scope)
  const agrabadOnly = await fetchAnalytics(`?area=${encodeURIComponent('Agrabad')}`);
  assert.equal(agrabadOnly.analytics.summary.total_reports, 1);
  assert.equal(workloadFor(agrabadOnly, crewAlpha.userId).total_assignments, 0);
  assert.equal(workloadFor(agrabadOnly, crewBeta.userId).total_assignments, 1);
  assert.equal(workloadFor(agrabadOnly, crewBeta.userId).verified_resolved_count, 1);

  const noMatchArea = await fetchAnalytics(`?area=${encodeURIComponent('Sylhet Missing Area')}`);
  assert.equal(noMatchArea.analytics.summary.total_reports, 0);
  assert.equal(workloadFor(noMatchArea, crewAlpha.userId).total_assignments, 0);
  assert.equal(workloadFor(noMatchArea, crewBeta.userId).total_assignments, 0);
});
