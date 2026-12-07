import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { getServerConfig } from '../config/env.ts';
import type { AppDatabase } from '../db/types.ts';
import { ALL_SRS_ROLES, type SrsRoleValue } from '../validation/validators.ts';

export const SESSION_COOKIE_NAME = 'pothsheba_sid';

export interface SessionPayload {
  sid: string;
  uid: string;
  role: SrsRoleValue;
  iat: number;
  exp: number;
}

export function resetSessionRevocationCacheForTests(): void {
  // Session revocations are now persisted directly in the database `revoked_sessions` table.
}

function signPayload(encodedPayload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(encodedPayload).digest('base64url');
}

export function createSessionToken(userId: string, role: string): string {
  const trimmedUserId = userId.trim();
  if (!trimmedUserId) {
    throw new Error('Cannot issue a session token without a valid user ID.');
  }
  if (!ALL_SRS_ROLES.includes(role as SrsRoleValue)) {
    throw new Error('Cannot issue a session token for an invalid role.');
  }

  const config = getServerConfig();
  const nowSeconds = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sid: crypto.randomBytes(24).toString('hex'),
    uid: trimmedUserId,
    role: role as SrsRoleValue,
    iat: nowSeconds,
    exp: nowSeconds + config.sessionTtlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(encoded, config.sessionSecret);
  return `${encoded}.${sig}`;
}

function parseAndVerifySignedPayload(
  token: string | undefined,
  sessionSecret: string,
  nowSeconds: number
): SessionPayload | null {
  if (!token || typeof token !== 'string') {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) {
    return null;
  }

  const expectedSig = signPayload(encoded, sessionSecret);
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');

  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Partial<SessionPayload>;
    if (
      typeof parsed.sid !== 'string' ||
      parsed.sid.length < 16 ||
      typeof parsed.uid !== 'string' ||
      parsed.uid.trim().length === 0 ||
      typeof parsed.role !== 'string' ||
      !ALL_SRS_ROLES.includes(parsed.role as SrsRoleValue) ||
      typeof parsed.iat !== 'number' ||
      !Number.isFinite(parsed.iat) ||
      typeof parsed.exp !== 'number' ||
      !Number.isFinite(parsed.exp)
    ) {
      return null;
    }

    if (parsed.exp <= parsed.iat || parsed.iat > nowSeconds + 60 || parsed.exp <= nowSeconds) {
      return null;
    }

    return parsed as SessionPayload;
  } catch {
    return null;
  }
}

export async function verifySessionToken(
  db: AppDatabase,
  token: string | undefined
): Promise<SessionPayload | null> {
  const config = getServerConfig();
  const nowSeconds = Math.floor(Date.now() / 1000);
  const payload = parseAndVerifySignedPayload(token, config.sessionSecret, nowSeconds);
  if (!payload) {
    return null;
  }

  const revokedRow = await db.get<{ sid: string }>(
    `SELECT sid FROM revoked_sessions WHERE sid = ? AND expires_at > ?`,
    payload.sid,
    nowSeconds
  );
  if (revokedRow) {
    return null;
  }

  return payload;
}

export async function revokeSessionToken(
  db: AppDatabase,
  token: string | undefined
): Promise<void> {
  const config = getServerConfig();
  const nowSeconds = Math.floor(Date.now() / 1000);
  const payload = parseAndVerifySignedPayload(token, config.sessionSecret, nowSeconds);
  if (!payload) {
    return;
  }

  await db.run(
    `INSERT INTO revoked_sessions (sid, expires_at, revoked_at)
     VALUES (?, ?, ?)
     ON CONFLICT (sid) DO NOTHING`,
    payload.sid,
    payload.exp,
    new Date().toISOString()
  );

  // Opportunistic cleanup of expired revocation records
  await db.run(`DELETE FROM revoked_sessions WHERE expires_at <= ?`, nowSeconds);
}

export function parseCookieHeader(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) {
    return undefined;
  }
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      const rawVal = pair.slice(idx + 1).trim();
      try {
        return decodeURIComponent(rawVal);
      } catch {
        return rawVal;
      }
    }
  }
  return undefined;
}

function isSecureTransport(req: Request): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string') {
    return forwardedProto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return req.secure;
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const config = getServerConfig();
  const secure = isSecureTransport(req);
  const directives = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${config.sessionTtlSeconds}`,
    ...(secure ? ['Secure', 'SameSite=None', 'Partitioned'] : ['SameSite=Lax']),
  ];
  res.setHeader('Set-Cookie', directives.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const secure = isSecureTransport(req);
  const directives = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    ...(secure ? ['Secure', 'SameSite=None', 'Partitioned'] : ['SameSite=Lax']),
  ];
  res.setHeader('Set-Cookie', directives.join('; '));
}
