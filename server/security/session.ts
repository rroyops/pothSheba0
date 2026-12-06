import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';
import { getServerConfig } from '../config/env.ts';
import { ALL_SRS_ROLES, type SrsRoleValue } from '../validation/validators.ts';

export const SESSION_COOKIE_NAME = 'pothsheba_sid';

export interface SessionPayload {
  sid: string;
  uid: string;
  role: SrsRoleValue;
  iat: number;
  exp: number;
}

// Track explicitly logged-out/rotated session IDs until expiration, keyed by database store path
const revocationStores = new Map<string, Map<string, number>>();

function getRevocationStoreKey(databasePath: string): string {
  if (databasePath === ':memory:') {
    return ':memory:';
  }
  return `${databasePath}.revoked-sessions.json`;
}

function getRevokedSessionMap(databasePath: string, nowSeconds: number): Map<string, number> {
  const storeKey = getRevocationStoreKey(databasePath);
  let store = revocationStores.get(storeKey);

  if (!store) {
    store = new Map<string, number>();
    if (storeKey !== ':memory:' && fs.existsSync(storeKey)) {
      try {
        const raw = fs.readFileSync(storeKey, 'utf8');
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        if (parsed && typeof parsed === 'object') {
          for (const [sid, exp] of Object.entries(parsed)) {
            if (typeof sid === 'string' && typeof exp === 'number' && Number.isFinite(exp) && exp > nowSeconds) {
              store.set(sid, exp);
            }
          }
        }
      } catch {
        // Ignore malformed sidecar file and start with a clean map
      }
    }
    revocationStores.set(storeKey, store);
  }

  let pruned = false;
  for (const [sid, exp] of store.entries()) {
    if (exp <= nowSeconds) {
      store.delete(sid);
      pruned = true;
    }
  }
  if (pruned && storeKey !== ':memory:') {
    persistRevocationMap(storeKey, store);
  }

  return store;
}

function persistRevocationMap(storeKey: string, store: Map<string, number>): void {
  if (storeKey === ':memory:') {
    return;
  }
  const dir = path.dirname(storeKey);
  fs.mkdirSync(dir, { recursive: true });
  const serialized = JSON.stringify(Object.fromEntries(store.entries()));
  const tempPath = `${storeKey}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tempPath, serialized, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tempPath, storeKey);
}

export function resetSessionRevocationCacheForTests(): void {
  revocationStores.clear();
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

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  const config = getServerConfig();
  const nowSeconds = Math.floor(Date.now() / 1000);
  const payload = parseAndVerifySignedPayload(token, config.sessionSecret, nowSeconds);
  if (!payload) {
    return null;
  }

  const revokedMap = getRevokedSessionMap(config.databasePath, nowSeconds);
  if (revokedMap.has(payload.sid)) {
    return null;
  }

  return payload;
}

export function revokeSessionToken(token: string | undefined): void {
  const config = getServerConfig();
  const nowSeconds = Math.floor(Date.now() / 1000);
  const payload = parseAndVerifySignedPayload(token, config.sessionSecret, nowSeconds);
  if (!payload) {
    return;
  }

  const storeKey = getRevocationStoreKey(config.databasePath);
  const revokedMap = getRevokedSessionMap(config.databasePath, nowSeconds);
  if (!revokedMap.has(payload.sid)) {
    revokedMap.set(payload.sid, payload.exp);
    persistRevocationMap(storeKey, revokedMap);
  }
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
