import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApiApp } from '../../server.ts';
import { closeDatabase, createDatabaseConnection } from '../db/connection.ts';
import { runMigrations } from '../db/migrate.ts';
import { hashPassword, verifyPassword } from '../security/password.ts';

function extractCookieValue(res: Response, name = 'pothsheba_sid'): string {
  const setCookie = res.headers.get('set-cookie');
  assert.ok(setCookie, 'Expected Set-Cookie header on auth response');
  const firstSegment = setCookie.split(';')[0];
  const eqIndex = firstSegment.indexOf('=');
  assert.ok(eqIndex > 0);
  const cookieName = firstSegment.slice(0, eqIndex).trim();
  assert.equal(cookieName, name);
  return firstSegment;
}

async function startIsolatedAuthServer() {
  const dataRoot = path.join(process.cwd(), 'data');
  fs.mkdirSync(dataRoot, { recursive: true });
  const tempDir = fs.mkdtempSync(path.join(dataRoot, 'test-auth-'));
  const prevDbPath = process.env.DATABASE_PATH;
  const prevSecret = process.env.SESSION_SECRET;

  process.env.DATABASE_PATH = path.join(tempDir, 'auth-test.sqlite');
  process.env.SESSION_SECRET = 'pothsheba_test_session_secret_0123456789';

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
      if (prevSecret === undefined) delete process.env.SESSION_SECRET;
      else process.env.SESSION_SECRET = prevSecret;
      fs.rmSync(tempDir, { recursive: true, force: true });
    },
  };
}

function apiHeaders(cookie?: string, extra?: Record<string, string>) {
  return {
    'Content-Type': 'application/json',
    'X-Requested-With': 'PothSheba-SPA',
    ...(cookie ? { Cookie: cookie } : {}),
    ...(extra ?? {}),
  };
}

test('password hashing uses salted scrypt and never stores plain text', () => {
  const plain = 'DhakaRoad#2026';
  const h1 = hashPassword(plain);
  const h2 = hashPassword(plain);

  assert.ok(h1.startsWith('scrypt$'));
  assert.notEqual(h1, plain);
  assert.notEqual(h1, h2, 'Each hash must use a fresh random salt');
  assert.equal(verifyPassword(plain, h1), true);
  assert.equal(verifyPassword('WrongPass#1', h1), false);
});

test('FR1-FR3 authentication, session lifecycle, password storage, and 6-role RBAC enforcement', async () => {
  const env = await startIsolatedAuthServer();
  const { baseUrl } = env;

  try {
    // 1. Unauthenticated access to protected endpoints fails with 401 while /api/auth/session reports false cleanly
    const unauthSession = await fetch(`${baseUrl}/api/auth/session`);
    assert.equal(unauthSession.status, 200);
    const unauthSessionBody = (await unauthSession.json()) as { authenticated: boolean; user: unknown };
    assert.equal(unauthSessionBody.authenticated, false);
    assert.equal(unauthSessionBody.user, null);

    const unauthMe = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(unauthMe.status, 401);
    const unauthAdmin = await fetch(`${baseUrl}/api/admin/users`);
    assert.equal(unauthAdmin.status, 401);
    const unauthRbac = await fetch(`${baseUrl}/api/rbac/citizen`);
    assert.equal(unauthRbac.status, 401);

    // 2. CSRF guard rejects mutations missing Origin and X-Requested-With
    const csrfBlocked = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: 'Blocked User',
        email: 'csrf@test.bd',
        phone: '+8801711000099',
        password: 'Password123!',
      }),
    });
    assert.equal(csrfBlocked.status, 403);

    // 3. Initial Admin Bootstrap works once and locks afterwards
    const bootStatus1 = await (await fetch(`${baseUrl}/api/auth/bootstrap-status`)).json() as {
      needsAdminBootstrap: boolean;
    };
    assert.equal(bootStatus1.needsAdminBootstrap, true);

    const bootRes = await fetch(`${baseUrl}/api/auth/bootstrap-admin`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        full_name: 'System Admin',
        email: 'admin@pothsheba.bd',
        phone: '+8801700000001',
        password: 'AdminPassword!1',
      }),
    });
    assert.equal(bootRes.status, 201);
    const adminCookie = extractCookieValue(bootRes);
    const bootBody = (await bootRes.json()) as { user: Record<string, unknown> };
    assert.equal(bootBody.user.role, 'administrator');
    assert.equal('password_hash' in bootBody.user, false);

    const bootStatus2 = await (await fetch(`${baseUrl}/api/auth/bootstrap-status`)).json() as {
      needsAdminBootstrap: boolean;
    };
    assert.equal(bootStatus2.needsAdminBootstrap, false);

    const bootSecondAttempt = await fetch(`${baseUrl}/api/auth/bootstrap-admin`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        full_name: 'Second Admin',
        email: 'admin2@pothsheba.bd',
        phone: '+8801700000099',
        password: 'AdminPassword!2',
      }),
    });
    assert.equal(bootSecondAttempt.status, 409);

    // 4. Citizen Registration (FR1): invalid input, privileged role denial, valid signup, duplicate prevention
    const invalidSignup = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        full_name: 'A',
        email: 'bad-email',
        phone: '12',
        password: 'short',
      }),
    });
    assert.equal(invalidSignup.status, 400);

    const privilegeEscalationAttempt = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        full_name: 'Sneaky Citizen',
        email: 'sneaky@pothsheba.bd',
        phone: '+8801700000002',
        password: 'Password123!',
        role: 'administrator',
      }),
    });
    assert.equal(privilegeEscalationAttempt.status, 403);

    const citizenSignupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        full_name: 'Rajat Roy',
        email: 'citizen@pothsheba.bd',
        phone: '+8801711000002',
        password: 'CitizenPass!1',
      }),
    });
    assert.equal(citizenSignupRes.status, 201);
    const citizenCookie1 = extractCookieValue(citizenSignupRes);
    const citizenBody = (await citizenSignupRes.json()) as { user: Record<string, unknown> };
    assert.equal(citizenBody.user.role, 'citizen');
    assert.equal('password_hash' in citizenBody.user, false);

    // Verify DB actually hashed the password
    const checkDb = createDatabaseConnection(env.dbPath);
    const rawRow = (await checkDb.get<{ password_hash: string }>(
      `SELECT password_hash FROM user_accounts WHERE email = ?`,
      'citizen@pothsheba.bd'
    ))!;
    await checkDb.close();
    assert.ok(rawRow.password_hash.startsWith('scrypt$'));
    assert.notEqual(rawRow.password_hash, 'CitizenPass!1');

    // Duplicate email & duplicate phone fail with 409
    const dupEmailRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        full_name: 'Another User',
        email: 'CITIZEN@pothsheba.bd',
        phone: '+8801711000088',
        password: 'Password123!',
      }),
    });
    assert.equal(dupEmailRes.status, 409);

    const dupPhoneRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        full_name: 'Another User',
        email: 'unique@pothsheba.bd',
        phone: '+8801711000002',
        password: 'Password123!',
      }),
    });
    assert.equal(dupPhoneRes.status, 409);

    // 5. Login (FR2), session fixation protection (cookie rotation), persistence & logout revocation
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({ email: 'citizen@pothsheba.bd', password: 'WrongPassword!' }),
    });
    assert.equal(badLogin.status, 401);

    const citizenLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: apiHeaders(citizenCookie1),
      body: JSON.stringify({ email: 'citizen@pothsheba.bd', password: 'CitizenPass!1' }),
    });
    assert.equal(citizenLoginRes.status, 200);
    const citizenCookie2 = extractCookieValue(citizenLoginRes);
    assert.notEqual(citizenCookie2, citizenCookie1, 'Login must rotate session cookie to prevent fixation');

    // Old pre-login session cookie must be revoked
    const oldMeRes = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: citizenCookie1 } });
    assert.equal(oldMeRes.status, 401);

    // Current session persists via /api/auth/me
    const activeMeRes = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: citizenCookie2 } });
    assert.equal(activeMeRes.status, 200);
    const activeMeBody = (await activeMeRes.json()) as { user: { email: string; role: string } };
    assert.equal(activeMeBody.user.email, 'citizen@pothsheba.bd');
    assert.equal(activeMeBody.user.role, 'citizen');

    // Logout revokes cookie server-side
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: apiHeaders(citizenCookie2),
      body: JSON.stringify({}),
    });
    assert.equal(logoutRes.status, 200);

    const postLogoutMe = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: citizenCookie2 } });
    assert.equal(postLogoutMe.status, 401);

    // 6. Administrator creates remaining 4 stakeholder roles and enforces 6-role RBAC (FR3)
    const stakeholderSpecs = [
      { role: 'municipal_authority', email: 'municipal@pothsheba.bd', phone: '+8801711000010' },
      { role: 'maintenance_team', email: 'maint@pothsheba.bd', phone: '+8801711000011' },
      { role: 'traffic_safety', email: 'traffic@pothsheba.bd', phone: '+8801711000012' },
      { role: 'iot_data_team', email: 'iot@pothsheba.bd', phone: '+8801711000013' },
    ] as const;

    const cookiesByRole: Record<string, string> = { administrator: adminCookie };

    // Re-login citizen for matrix checks
    const citizenLoginAgain = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({ email: 'citizen@pothsheba.bd', password: 'CitizenPass!1' }),
    });
    cookiesByRole.citizen = extractCookieValue(citizenLoginAgain);

    for (const spec of stakeholderSpecs) {
      const createRes = await fetch(`${baseUrl}/api/admin/users`, {
        method: 'POST',
        headers: apiHeaders(adminCookie),
        body: JSON.stringify({
          full_name: `Officer ${spec.role}`,
          email: spec.email,
          phone: spec.phone,
          password: 'StaffPassword!1',
          role: spec.role,
          account_status: 'active',
        }),
      });
      assert.equal(createRes.status, 201);

      const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify({ email: spec.email, password: 'StaffPassword!1' }),
      });
      assert.equal(loginRes.status, 200);
      cookiesByRole[spec.role] = extractCookieValue(loginRes);
    }

    // Verify Citizen cannot access privileged APIs
    assert.equal(
      (await fetch(`${baseUrl}/api/rbac/citizen`, { headers: { Cookie: cookiesByRole.citizen } })).status,
      200
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/rbac/municipal-authority`, { headers: { Cookie: cookiesByRole.citizen } })).status,
      403
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/rbac/iot-data-team`, { headers: { Cookie: cookiesByRole.citizen } })).status,
      403
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/users`, { headers: { Cookie: cookiesByRole.citizen } })).status,
      403
    );

    // Verify Maintenance Team scope
    assert.equal(
      (await fetch(`${baseUrl}/api/rbac/maintenance-team`, { headers: { Cookie: cookiesByRole.maintenance_team } })).status,
      200
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/rbac/iot-data-team`, { headers: { Cookie: cookiesByRole.maintenance_team } })).status,
      403
    );

    // Verify Traffic & Safety scope
    assert.equal(
      (await fetch(`${baseUrl}/api/rbac/traffic-safety`, { headers: { Cookie: cookiesByRole.traffic_safety } })).status,
      200
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/rbac/maintenance-team`, { headers: { Cookie: cookiesByRole.traffic_safety } })).status,
      403
    );

    // Verify IoT / Data Team scope
    assert.equal(
      (await fetch(`${baseUrl}/api/rbac/iot-data-team`, { headers: { Cookie: cookiesByRole.iot_data_team } })).status,
      200
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/rbac/municipal-authority`, { headers: { Cookie: cookiesByRole.iot_data_team } })).status,
      403
    );

    // Verify Municipal Authority scope (allowed operational review, denied admin mutations)
    assert.equal(
      (await fetch(`${baseUrl}/api/rbac/municipal-authority`, { headers: { Cookie: cookiesByRole.municipal_authority } })).status,
      200
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/admin/users`, { headers: { Cookie: cookiesByRole.municipal_authority } })).status,
      403
    );

    // Verify Admin directory never returns password_hash & suspending citizen immediately blocks session
    const dirRes = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Cookie: cookiesByRole.administrator },
    });
    assert.equal(dirRes.status, 200);
    const dirBody = (await dirRes.json()) as { users: Array<Record<string, unknown>> };
    assert.equal(dirBody.users.length, 6);
    for (const u of dirBody.users) {
      assert.equal('password_hash' in u, false);
    }

    const citizenRecord = dirBody.users.find((u) => u.email === 'citizen@pothsheba.bd');
    assert.ok(citizenRecord);

    const suspendRes = await fetch(`${baseUrl}/api/admin/users/${citizenRecord.user_id}`, {
      method: 'PATCH',
      headers: apiHeaders(adminCookie),
      body: JSON.stringify({ account_status: 'suspended' }),
    });
    assert.equal(suspendRes.status, 200);

    const suspendedCitizenMe = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: cookiesByRole.citizen },
    });
    assert.equal(suspendedCitizenMe.status, 401);

    const suspendedLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({ email: 'citizen@pothsheba.bd', password: 'CitizenPass!1' }),
    });
    assert.equal(suspendedLogin.status, 403);
  } finally {
    await env.cleanup();
  }
});
