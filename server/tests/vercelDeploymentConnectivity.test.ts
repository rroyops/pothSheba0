import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApiApp } from '../../server.ts';
import { normalizeApiBaseUrl, resolveApiUrl } from '../../src/services/apiClient.ts';
import { isCorsOriginAllowed, parseCorsAllowedOrigins } from '../config/env.ts';
import { closeDatabase, createDatabaseConnection } from '../db/connection.ts';
import { runMigrations } from '../db/migrate.ts';

function extractCookieHeaderValue(res: Response, name = 'pothsheba_sid'): {
  cookiePair: string;
  rawHeader: string;
} {
  const setCookie = res.headers.get('set-cookie');
  assert.ok(setCookie, `Expected Set-Cookie header for ${name}`);
  return {
    cookiePair: setCookie.split(';')[0],
    rawHeader: setCookie,
  };
}

async function startIsolatedDeploymentServer(allowedOriginsCsv: string) {
  const dataRoot = path.join(process.cwd(), 'data');
  fs.mkdirSync(dataRoot, { recursive: true });
  const tempDir = fs.mkdtempSync(path.join(dataRoot, 'test-vercel-deploy-'));
  const dbPath = path.join(tempDir, 'vercel-deploy.sqlite');
  const uploadsDir = path.join(tempDir, 'uploads');

  const prevDbPath = process.env.DATABASE_PATH;
  const prevUploadsDir = process.env.UPLOADS_DIR;
  const prevSecret = process.env.SESSION_SECRET;
  const prevCors = process.env.CORS_ALLOWED_ORIGINS;
  const prevGemini = process.env.GEMINI_API_KEY;

  process.env.DATABASE_PATH = dbPath;
  process.env.UPLOADS_DIR = uploadsDir;
  process.env.SESSION_SECRET = 'pothsheba_vercel_connectivity_secret_key_987654321';
  process.env.CORS_ALLOWED_ORIGINS = allowedOriginsCsv;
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
    cleanup: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await closeDatabase();
      if (prevDbPath === undefined) delete process.env.DATABASE_PATH;
      else process.env.DATABASE_PATH = prevDbPath;
      if (prevUploadsDir === undefined) delete process.env.UPLOADS_DIR;
      else process.env.UPLOADS_DIR = prevUploadsDir;
      if (prevSecret === undefined) delete process.env.SESSION_SECRET;
      else process.env.SESSION_SECRET = prevSecret;
      if (prevCors === undefined) delete process.env.CORS_ALLOWED_ORIGINS;
      else process.env.CORS_ALLOWED_ORIGINS = prevCors;
      if (prevGemini === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevGemini;
      fs.rmSync(tempDir, { recursive: true, force: true });
    },
  };
}

test('Frontend API URL resolver normalizes VITE_API_BASE_URL without duplicating /api', () => {
  assert.equal(normalizeApiBaseUrl(undefined), '');
  assert.equal(normalizeApiBaseUrl(''), '');
  assert.equal(normalizeApiBaseUrl('https://api.pothsheba.example.com/'), 'https://api.pothsheba.example.com');
  assert.equal(normalizeApiBaseUrl('https://api.pothsheba.example.com/api'), 'https://api.pothsheba.example.com');
  assert.equal(normalizeApiBaseUrl('https://api.pothsheba.example.com/api/'), 'https://api.pothsheba.example.com');
  assert.equal(normalizeApiBaseUrl('ftp://invalid.example.com'), '');

  assert.equal(resolveApiUrl('/api/auth/signup', ''), '/api/auth/signup');
  assert.equal(
    resolveApiUrl('/api/auth/signup', 'https://backend.example.com/'),
    'https://backend.example.com/api/auth/signup'
  );
  assert.equal(
    resolveApiUrl('api/auth/login', 'https://backend.example.com/api/'),
    'https://backend.example.com/api/auth/login'
  );
});

test('CORS origin parsing rejects wildcard * and enforces explicit allowlists', () => {
  const allowed = parseCorsAllowedOrigins(
    '*, https://pothsheba-app.vercel.app/, https://*.vercel.app',
    'https://api.pothsheba.example.com'
  );
  assert.equal(allowed.includes('*'), false);
  assert.equal(isCorsOriginAllowed('https://pothsheba-app.vercel.app', allowed), true);
  assert.equal(isCorsOriginAllowed('https://preview-123.vercel.app', allowed), true);
  assert.equal(isCorsOriginAllowed('https://api.pothsheba.example.com', allowed), true);
  assert.equal(isCorsOriginAllowed('https://evil-phishing.example.com', allowed), false);
});

test('Cross-origin Vercel -> Express auth lifecycle, OPTIONS preflight, cookies, and JSON 404 handling', async (t) => {
  const vercelOrigin = 'https://pothsheba-prod.vercel.app';
  const srv = await startIsolatedDeploymentServer(vercelOrigin);
  t.after(async () => {
    await srv.cleanup();
  });

  // 1. OPTIONS preflight for allowed Vercel origin
  const preflightAllowed = await fetch(`${srv.baseUrl}/api/auth/signup`, {
    method: 'OPTIONS',
    headers: {
      Origin: vercelOrigin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'Content-Type, X-Requested-With',
    },
  });
  assert.equal(preflightAllowed.status, 204);
  assert.equal(preflightAllowed.headers.get('access-control-allow-origin'), vercelOrigin);
  assert.equal(preflightAllowed.headers.get('access-control-allow-credentials'), 'true');
  assert.match(preflightAllowed.headers.get('access-control-allow-headers') ?? '', /X-Requested-With/);
  assert.equal(preflightAllowed.headers.get('vary'), 'Origin');

  // 2. OPTIONS preflight for disallowed origin returns 403 JSON without wildcard *
  const preflightBlocked = await fetch(`${srv.baseUrl}/api/auth/signup`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://untrusted-site.example.com',
      'Access-Control-Request-Method': 'POST',
    },
  });
  assert.equal(preflightBlocked.status, 403);
  assert.equal(preflightBlocked.headers.get('access-control-allow-origin'), null);

  // 3. Health check returns 200 JSON + exact CORS headers
  const healthRes = await fetch(`${srv.baseUrl}/api/health`, {
    headers: { Origin: vercelOrigin },
  });
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.headers.get('access-control-allow-origin'), vercelOrigin);
  const healthJson = (await healthRes.json()) as { status: string; database: { connected: boolean } };
  assert.equal(healthJson.status, 'ok');
  assert.equal(healthJson.database.connected, true);

  // 4. Unknown API route returns JSON 404, never HTML
  const missingApiRes = await fetch(`${srv.baseUrl}/api/does-not-exist`, {
    headers: { Origin: vercelOrigin },
  });
  assert.equal(missingApiRes.status, 404);
  assert.match(missingApiRes.headers.get('content-type') ?? '', /application\/json/);
  const missingJson = (await missingApiRes.json()) as { error: string };
  assert.ok(missingJson.error.length > 0);

  // 5. Bootstrap status & Admin bootstrap
  const bootStatusBefore = await fetch(`${srv.baseUrl}/api/auth/bootstrap-status`, {
    headers: { Origin: vercelOrigin },
  });
  assert.equal(bootStatusBefore.status, 200);
  assert.equal(((await bootStatusBefore.json()) as { needsAdminBootstrap: boolean }).needsAdminBootstrap, true);

  const bootAdminRes = await fetch(`${srv.baseUrl}/api/auth/bootstrap-admin`, {
    method: 'POST',
    headers: {
      Origin: vercelOrigin,
      'Content-Type': 'application/json',
      'X-Requested-With': 'PothSheba-SPA',
      'X-Forwarded-Proto': 'https',
    },
    body: JSON.stringify({
      full_name: 'Vercel Prod Admin',
      email: 'admin.vercel@pothsheba.bd',
      phone: '+8801714000001',
      password: 'AdminProdPassword!2026',
    }),
  });
  assert.equal(bootAdminRes.status, 201);

  // 6. Public role self-assignment rejected (403) and Citizen Signup over HTTPS reverse proxy -> 201 + SameSite=None; Secure; Partitioned cookie
  const signupHeaders = {
    Origin: vercelOrigin,
    'Content-Type': 'application/json',
    'X-Requested-With': 'PothSheba-SPA',
    'X-Forwarded-Proto': 'https',
  };
  const roleSelfAssignRes = await fetch(`${srv.baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: signupHeaders,
    body: JSON.stringify({
      full_name: 'Privilege Escalation Attempt',
      email: 'escalation.vercel@pothsheba.bd',
      phone: '+8801714000099',
      password: 'CitizenProdPassword!2026',
      role: 'administrator',
    }),
  });
  assert.equal(roleSelfAssignRes.status, 403);
  assert.equal(
    ((await roleSelfAssignRes.json()) as { code: string }).code,
    'ROLE_SELF_ASSIGNMENT_FORBIDDEN'
  );

  const signupRes = await fetch(`${srv.baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: signupHeaders,
    body: JSON.stringify({
      full_name: 'Nusrat Jahan',
      email: 'nusrat.vercel@pothsheba.bd',
      phone: '+8801714000002',
      password: 'CitizenProdPassword!2026',
    }),
  });
  assert.equal(signupRes.status, 201);
  assert.equal(signupRes.headers.get('access-control-allow-origin'), vercelOrigin);
  assert.equal(signupRes.headers.get('access-control-allow-credentials'), 'true');
  const signupCookie = extractCookieHeaderValue(signupRes);
  assert.match(signupCookie.rawHeader, /HttpOnly/);
  assert.match(signupCookie.rawHeader, /Secure/);
  assert.match(signupCookie.rawHeader, /SameSite=None/);
  assert.match(signupCookie.rawHeader, /Partitioned/);
  const signupBody = (await signupRes.json()) as { user: { role: string; email: string } };
  assert.equal(signupBody.user.role, 'citizen');
  assert.equal(signupBody.user.email, 'nusrat.vercel@pothsheba.bd');

  // 7. Weak password, duplicate email, and duplicate phone rejections
  const weakPwdRes = await fetch(`${srv.baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: signupHeaders,
    body: JSON.stringify({
      full_name: 'Weak Pass User',
      email: 'weak@pothsheba.bd',
      phone: '+8801714000003',
      password: '123',
    }),
  });
  assert.equal(weakPwdRes.status, 400);

  const dupEmailRes = await fetch(`${srv.baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: signupHeaders,
    body: JSON.stringify({
      full_name: 'Dup Email',
      email: 'nusrat.vercel@pothsheba.bd',
      phone: '+8801714000004',
      password: 'CitizenProdPassword!2026',
    }),
  });
  assert.equal(dupEmailRes.status, 409);

  const dupPhoneRes = await fetch(`${srv.baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: signupHeaders,
    body: JSON.stringify({
      full_name: 'Dup Phone',
      email: 'unique.citizen@pothsheba.bd',
      phone: '01714000002',
      password: 'CitizenProdPassword!2026',
    }),
  });
  assert.equal(dupPhoneRes.status, 409);

  // 8. Session + /api/auth/me + logout + unauthenticated check + login
  const sessionRes = await fetch(`${srv.baseUrl}/api/auth/session`, {
    headers: { Origin: vercelOrigin, Cookie: signupCookie.cookiePair },
  });
  assert.equal(sessionRes.status, 200);
  const sessionBody = (await sessionRes.json()) as { authenticated: boolean; user: { email: string } };
  assert.equal(sessionBody.authenticated, true);
  assert.equal(sessionBody.user.email, 'nusrat.vercel@pothsheba.bd');

  const meRes = await fetch(`${srv.baseUrl}/api/auth/me`, {
    headers: { Origin: vercelOrigin, Cookie: signupCookie.cookiePair },
  });
  assert.equal(meRes.status, 200);

  const logoutRes = await fetch(`${srv.baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: { ...signupHeaders, Cookie: signupCookie.cookiePair },
    body: JSON.stringify({}),
  });
  assert.equal(logoutRes.status, 200);

  const meAfterLogout = await fetch(`${srv.baseUrl}/api/auth/me`, {
    headers: { Origin: vercelOrigin, Cookie: signupCookie.cookiePair },
  });
  assert.equal(meAfterLogout.status, 401);

  const loginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: signupHeaders,
    body: JSON.stringify({
      email: 'nusrat.vercel@pothsheba.bd',
      password: 'CitizenProdPassword!2026',
    }),
  });
  assert.equal(loginRes.status, 200);
  const loginCookie = extractCookieHeaderValue(loginRes);
  assert.notEqual(loginCookie.cookiePair, signupCookie.cookiePair);
});
