import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApiApp } from '../../server.ts';
import { closeDatabase, createDatabaseConnection } from '../db/connection.ts';
import { runMigrations } from '../db/migrate.ts';
import { resolveEvidenceFilePath, verifyFileMagicBytes } from '../security/uploadStorage.ts';

// Minimal valid 1x1 PNG binary signature + chunks
const SAMPLE_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c49444154789c636060600000000400012734270a0000000049454e44ae426082',
  'hex'
);
const SAMPLE_PDF_BUFFER = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n', 'utf8');

function extractCookieValue(res: Response, name = 'pothsheba_sid'): string {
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

async function startIsolatedReportServer() {
  const dataRoot = path.join(process.cwd(), 'data');
  fs.mkdirSync(dataRoot, { recursive: true });
  const tempDir = fs.mkdtempSync(path.join(dataRoot, 'test-reports-'));
  const uploadsDir = path.join(tempDir, 'uploads');
  const prevDbPath = process.env.DATABASE_PATH;
  const prevUploadsDir = process.env.UPLOADS_DIR;
  const prevSecret = process.env.SESSION_SECRET;

  process.env.DATABASE_PATH = path.join(tempDir, 'reports-test.sqlite');
  process.env.UPLOADS_DIR = uploadsDir;
  process.env.SESSION_SECRET = 'pothsheba_reports_test_secret_0123456789';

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
    uploadsDir,
    cleanup: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await closeDatabase();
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

test('uploadStorage enforces magic-byte verification and blocks path traversal', () => {
  assert.equal(verifyFileMagicBytes('image/png', SAMPLE_PNG_BUFFER), true);
  assert.equal(verifyFileMagicBytes('application/pdf', SAMPLE_PDF_BUFFER), true);
  assert.equal(verifyFileMagicBytes('image/png', Buffer.from('NOT_A_PNG_FILE')), false);

  const safeDir = path.join(process.cwd(), 'data', 'uploads');
  const validName = 'ev_0123456789abcdef01234567.png';
  const resolved = resolveEvidenceFilePath(safeDir, validName);
  assert.equal(resolved, path.resolve(safeDir, validName));

  assert.throws(() => resolveEvidenceFilePath(safeDir, '../secret.txt'));
  assert.throws(() => resolveEvidenceFilePath(safeDir, '..\\secret.txt'));
  assert.throws(() => resolveEvidenceFilePath(safeDir, 'ev_short.png'));
});

test('FR4, FR5, FR6, FR8, FR13, FR23, FR28 end-to-end reporting, evidence security, ownership tracking, and history', async () => {
  const env = await startIsolatedReportServer();
  const { baseUrl, dbPath, uploadsDir } = env;

  try {
    // 1. Seeded categories endpoint works cleanly
    const catRes = await fetch(`${baseUrl}/api/categories`);
    assert.equal(catRes.status, 200);
    const catBody = (await catRes.json()) as { categories: Array<{ category_id: string }> };
    assert.equal(catBody.categories.length, 4);
    assert.ok(catBody.categories.some((c) => c.category_id === 'cat_pothole'));

    // 2. Unauthenticated requests rejected with 401
    assert.equal((await fetch(`${baseUrl}/api/reports`)).status, 401);
    assert.equal(
      (
        await fetch(`${baseUrl}/api/reports`, {
          method: 'POST',
          headers: { 'X-Requested-With': 'PothSheba-SPA' },
          body: new FormData(),
        })
      ).status,
      401
    );

    // 3. Bootstrap Admin & provision stakeholder accounts
    const bootRes = await fetch(`${baseUrl}/api/auth/bootstrap-admin`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({
        full_name: 'Admin Root',
        email: 'admin@pothsheba.bd',
        phone: '+8801710000001',
        password: 'AdminPassword123!',
      }),
    });
    assert.equal(bootRes.status, 201);
    const adminCookie = extractCookieValue(bootRes);

    const createRoleUser = async (
      full_name: string,
      email: string,
      phone: string,
      role: string
    ) => {
      const res = await fetch(`${baseUrl}/api/admin/users`, {
        method: 'POST',
        headers: jsonHeaders(adminCookie),
        body: JSON.stringify({
          full_name,
          email,
          phone,
          password: 'StakeholderPass123!',
          role,
          account_status: 'active',
        }),
      });
      assert.equal(res.status, 201);
      const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify({ email, password: 'StakeholderPass123!' }),
      });
      assert.equal(loginRes.status, 200);
      return extractCookieValue(loginRes);
    };

    const municipalCookie = await createRoleUser(
      'Dhaka Municipal Officer',
      'municipal@pothsheba.bd',
      '+8801710000002',
      'municipal_authority'
    );
    const maintenanceCookie = await createRoleUser(
      'Road Crew Lead',
      'crew@pothsheba.bd',
      '+8801710000003',
      'maintenance_team'
    );
    const trafficCookie = await createRoleUser(
      'Traffic Inspector',
      'traffic@pothsheba.bd',
      '+8801710000004',
      'traffic_safety'
    );
    const iotCookie = await createRoleUser(
      'IoT Engineer',
      'iot@pothsheba.bd',
      '+8801710000005',
      'iot_data_team'
    );

    const signUpCitizen = async (full_name: string, email: string, phone: string) => {
      const res = await fetch(`${baseUrl}/api/auth/signup`, {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify({ full_name, email, phone, password: 'CitizenPass123!' }),
      });
      assert.equal(res.status, 201);
      return extractCookieValue(res);
    };

    const citizenACookie = await signUpCitizen('Citizen A', 'citizena@test.bd', '+8801710000010');
    const citizenBCookie = await signUpCitizen('Citizen B', 'citizenb@test.bd', '+8801710000011');

    // 4. IoT / Data Team is forbidden (403) from reporting & issue tracking
    assert.equal(
      (await fetch(`${baseUrl}/api/reports`, { headers: { Cookie: iotCookie } })).status,
      403
    );
    const iotPostForm = new FormData();
    iotPostForm.append('title', 'Sensor issue');
    iotPostForm.append('description', 'Attempt from IoT team');
    iotPostForm.append('category_id', 'cat_pothole');
    iotPostForm.append('latitude', '23.8069');
    iotPostForm.append('longitude', '90.3687');
    iotPostForm.append('address', 'Mirpur 10');
    iotPostForm.append('area_name', 'Dhaka');
    assert.equal(
      (
        await fetch(`${baseUrl}/api/reports`, {
          method: 'POST',
          headers: { Cookie: iotCookie, 'X-Requested-With': 'PothSheba-SPA' },
          body: iotPostForm,
        })
      ).status,
      403
    );

    // 5. Validation checks (FR13): outside Bangladesh bounds & spoofed evidence file
    const badCoordsForm = new FormData();
    badCoordsForm.append('title', 'London street pothole');
    badCoordsForm.append('description', 'Testing outside Bangladesh bounds validation.');
    badCoordsForm.append('category_id', 'cat_pothole');
    badCoordsForm.append('latitude', '51.5074');
    badCoordsForm.append('longitude', '-0.1278');
    badCoordsForm.append('address', 'Baker Street');
    badCoordsForm.append('area_name', 'London');
    const badCoordsRes = await fetch(`${baseUrl}/api/reports`, {
      method: 'POST',
      headers: { Cookie: citizenACookie, 'X-Requested-With': 'PothSheba-SPA' },
      body: badCoordsForm,
    });
    assert.equal(badCoordsRes.status, 400);

    const spoofedFileForm = new FormData();
    spoofedFileForm.append('title', 'Fake PNG signature test');
    spoofedFileForm.append('description', 'Should fail server magic-byte verification.');
    spoofedFileForm.append('category_id', 'cat_pothole');
    spoofedFileForm.append('latitude', '23.8069');
    spoofedFileForm.append('longitude', '90.3687');
    spoofedFileForm.append('address', 'Begum Rokeya Sarani');
    spoofedFileForm.append('area_name', 'Mirpur-10, Dhaka');
    spoofedFileForm.append(
      'evidence',
      new Blob([Buffer.from('<html>not-png</html>')], { type: 'image/png' }),
      'spoof.png'
    );
    const spoofRes = await fetch(`${baseUrl}/api/reports`, {
      method: 'POST',
      headers: { Cookie: citizenACookie, 'X-Requested-With': 'PothSheba-SPA' },
      body: spoofedFileForm,
    });
    assert.equal(spoofRes.status, 400);
    const spoofBody = (await spoofRes.json()) as { code: string };
    assert.equal(spoofBody.code, 'INVALID_FILE_SIGNATURE');

    // Oversized >5MB file rejected cleanly
    const oversizedForm = new FormData();
    oversizedForm.append('title', 'Oversized upload test');
    oversizedForm.append('description', 'Should exceed 5 MB upload limit cleanly.');
    oversizedForm.append('category_id', 'cat_pothole');
    oversizedForm.append('latitude', '23.8069');
    oversizedForm.append('longitude', '90.3687');
    oversizedForm.append('address', 'Begum Rokeya Sarani');
    oversizedForm.append('area_name', 'Mirpur-10, Dhaka');
    const bigBuf = Buffer.concat([SAMPLE_PNG_BUFFER, Buffer.alloc(5 * 1024 * 1024 + 32)]);
    oversizedForm.append('evidence', new Blob([bigBuf], { type: 'image/png' }), 'big.png');
    const oversizedRes = await fetch(`${baseUrl}/api/reports`, {
      method: 'POST',
      headers: { Cookie: citizenACookie, 'X-Requested-With': 'PothSheba-SPA' },
      body: oversizedForm,
    });
    assert.equal(oversizedRes.status, 400);
    assert.equal(((await oversizedRes.json()) as { code: string }).code, 'INVALID_FILE_SIZE');

    // 6. Valid submission by Citizen A with PNG evidence (FR4, FR5, FR6)
    const validForm = new FormData();
    validForm.append('title', 'Mirpur-10 Intersection Deep Pothole');
    validForm.append('description', 'Large pothole slowing northbound traffic near Fire Station.');
    validForm.append('category_id', 'cat_pothole');
    validForm.append('latitude', '23.8069');
    validForm.append('longitude', '90.3687');
    validForm.append('address', 'Begum Rokeya Sarani');
    validForm.append('area_name', 'Mirpur-10, Dhaka');
    validForm.append('evidence', new Blob([SAMPLE_PNG_BUFFER], { type: 'image/png' }), 'road.png');

    const createRes = await fetch(`${baseUrl}/api/reports`, {
      method: 'POST',
      headers: { Cookie: citizenACookie, 'X-Requested-With': 'PothSheba-SPA' },
      body: validForm,
    });
    assert.equal(createRes.status, 201);
    const createdBody = (await createRes.json()) as {
      report: {
        report_id: string;
        current_status: string;
        evidence: Array<{ evidence_id: string; file_type: string }>;
        history: Array<{ previous_status: string | null; new_status: string }>;
      };
    };
    const reportId = createdBody.report.report_id;
    const evidenceId = createdBody.report.evidence[0].evidence_id;
    assert.match(reportId, /^PS-\d{4}-[A-F0-9]+$/);
    assert.equal(createdBody.report.current_status, 'submitted');
    assert.equal(createdBody.report.evidence.length, 1);
    assert.equal(createdBody.report.history.length, 1);
    assert.equal(createdBody.report.history[0].previous_status, null);
    assert.equal(createdBody.report.history[0].new_status, 'submitted');

    // Verify filesystem upload exists and DB stores only safe filename metadata
    const verifyDb = createDatabaseConnection(dbPath);
    const evRow = (await verifyDb.get<{ file_path: string }>(
      `SELECT file_path FROM supporting_evidence WHERE evidence_id = ?`,
      evidenceId
    ))!;
    assert.match(evRow.file_path, /^ev_[a-f0-9]{24}\.png$/);
    assert.equal(fs.existsSync(path.join(uploadsDir, evRow.file_path)), true);
    await verifyDb.close();

    // 7. FR8: Maintenance team can submit & track own report
    const maintForm = new FormData();
    maintForm.append('title', 'Broken Drainage Grate Near Motijheel');
    maintForm.append('description', 'Field crew observed broken drainage grate causing hazard.');
    maintForm.append('category_id', 'cat_hazard');
    maintForm.append('latitude', '23.7330');
    maintForm.append('longitude', '90.4172');
    maintForm.append('address', 'Motijheel Commercial Area');
    maintForm.append('area_name', 'Motijheel, Dhaka');
    const maintCreateRes = await fetch(`${baseUrl}/api/reports`, {
      method: 'POST',
      headers: { Cookie: maintenanceCookie, 'X-Requested-With': 'PothSheba-SPA' },
      body: maintForm,
    });
    assert.equal(maintCreateRes.status, 201);
    const maintReportId = ((await maintCreateRes.json()) as { report: { report_id: string } }).report
      .report_id;

    // 8. FR23 ownership & privacy verification
    const citizenAList = (await (
      await fetch(`${baseUrl}/api/reports`, { headers: { Cookie: citizenACookie } })
    ).json()) as { reports: Array<{ report_id: string }> };
    assert.deepEqual(
      citizenAList.reports.map((r) => r.report_id),
      [reportId]
    );

    const citizenBList = (await (
      await fetch(`${baseUrl}/api/reports`, { headers: { Cookie: citizenBCookie } })
    ).json()) as { reports: Array<{ report_id: string }> };
    assert.equal(citizenBList.reports.length, 0);

    // Citizen B cannot view Citizen A's report or download its evidence
    assert.equal(
      (await fetch(`${baseUrl}/api/reports/${reportId}`, { headers: { Cookie: citizenBCookie } }))
        .status,
      403
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/reports/${reportId}/evidence/${evidenceId}`, {
          headers: { Cookie: citizenBCookie },
        })
      ).status,
      403
    );

    // Maintenance team sees own report but cannot view Citizen A's report directly via FR23 tracking
    const maintList = (await (
      await fetch(`${baseUrl}/api/reports`, { headers: { Cookie: maintenanceCookie } })
    ).json()) as { reports: Array<{ report_id: string }> };
    assert.deepEqual(
      maintList.reports.map((r) => r.report_id),
      [maintReportId]
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/reports/${reportId}`, {
          headers: { Cookie: maintenanceCookie },
        })
      ).status,
      403
    );

    // Citizen A downloads own evidence with nosniff security header
    const dlRes = await fetch(`${baseUrl}/api/reports/${reportId}/evidence/${evidenceId}`, {
      headers: { Cookie: citizenACookie },
    });
    assert.equal(dlRes.status, 200);
    assert.equal(dlRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(dlRes.headers.get('content-type')?.includes('image/png'), true);
    const dlBuf = Buffer.from(await dlRes.arrayBuffer());
    assert.equal(Buffer.compare(dlBuf, SAMPLE_PNG_BUFFER), 0);

    // Traffic & Safety Authority can inspect both reports without seeing reporter PII
    const trafficListRes = await fetch(`${baseUrl}/api/reports`, {
      headers: { Cookie: trafficCookie },
    });
    assert.equal(trafficListRes.status, 200);
    const trafficBodyText = await trafficListRes.text();
    assert.equal(trafficBodyText.includes('citizena@test.bd'), false);
    assert.equal(trafficBodyText.includes('+8801710000010'), false);
    assert.equal(trafficBodyText.includes('password_hash'), false);

    // 9. Attach additional PDF evidence to Citizen A's report
    const addPdfForm = new FormData();
    addPdfForm.append(
      'evidence',
      new Blob([SAMPLE_PDF_BUFFER], { type: 'application/pdf' }),
      'sketch.pdf'
    );
    const addPdfRes = await fetch(`${baseUrl}/api/reports/${reportId}/evidence`, {
      method: 'POST',
      headers: { Cookie: citizenACookie, 'X-Requested-With': 'PothSheba-SPA' },
      body: addPdfForm,
    });
    assert.equal(addPdfRes.status, 201);

    // Exceeding 3 total files across attachments rejected cleanly
    const tooManyForm = new FormData();
    tooManyForm.append('evidence', new Blob([SAMPLE_PNG_BUFFER], { type: 'image/png' }), 'a.png');
    tooManyForm.append('evidence', new Blob([SAMPLE_PNG_BUFFER], { type: 'image/png' }), 'b.png');
    const tooManyRes = await fetch(`${baseUrl}/api/reports/${reportId}/evidence`, {
      method: 'POST',
      headers: { Cookie: citizenACookie, 'X-Requested-With': 'PothSheba-SPA' },
      body: tooManyForm,
    });
    assert.equal(tooManyRes.status, 400);
    assert.equal(((await tooManyRes.json()) as { code: string }).code, 'TOO_MANY_EVIDENCE_FILES');

    // 10. FR28 Append-only ReportHistory & Status Transition RBAC
    const citizenStatusAttempt = await fetch(`${baseUrl}/api/reports/${reportId}/status`, {
      method: 'PATCH',
      headers: jsonHeaders(citizenACookie),
      body: JSON.stringify({ status: 'resolved', remarks: 'Citizen cannot self-resolve' }),
    });
    assert.equal(citizenStatusAttempt.status, 403);

    const step1Res = await fetch(`${baseUrl}/api/reports/${reportId}/status`, {
      method: 'PATCH',
      headers: jsonHeaders(municipalCookie),
      body: JSON.stringify({
        status: 'validated',
        remarks: 'Coordinates and pothole evidence verified.',
      }),
    });
    assert.equal(step1Res.status, 200);

    const step2Res = await fetch(`${baseUrl}/api/reports/${reportId}/status`, {
      method: 'PATCH',
      headers: jsonHeaders(municipalCookie),
      body: JSON.stringify({
        status: 'under_review',
        remarks: 'Scheduled for municipal review.',
      }),
    });
    assert.equal(step2Res.status, 200);
    const step2Body = (await step2Res.json()) as {
      report: {
        current_status: string;
        history: Array<{
          previous_status: string | null;
          new_status: string;
          remarks: string;
        }>;
      };
    };

    assert.equal(step2Body.report.current_status, 'under_review');
    assert.equal(step2Body.report.history.length, 3);
    assert.equal(step2Body.report.history[0].previous_status, null);
    assert.equal(step2Body.report.history[0].new_status, 'submitted');
    assert.equal(step2Body.report.history[1].previous_status, 'submitted');
    assert.equal(step2Body.report.history[1].new_status, 'validated');
    assert.equal(step2Body.report.history[2].previous_status, 'validated');
    assert.equal(step2Body.report.history[2].new_status, 'under_review');
  } finally {
    await env.cleanup();
  }
});
