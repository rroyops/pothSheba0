import type { NextFunction, Request, Response } from 'express';
import { getDatabase } from '../db/connection.ts';
import {
  clearSessionCookie,
  parseCookieHeader,
  revokeSessionToken,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from '../security/session.ts';
import { getPublicUserById, type PublicUserAccount } from '../services/authService.ts';
import type { SrsRoleValue } from '../validation/validators.ts';

declare global {
  namespace Express {
    interface Request {
      authUser?: PublicUserAccount;
    }
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = parseCookieHeader(req.headers.cookie, SESSION_COOKIE_NAME);
  const payload = verifySessionToken(token);

  if (!payload) {
    if (token) {
      clearSessionCookie(req, res);
    }
    res.status(401).json({
      error: 'Authentication required.',
      code: 'UNAUTHENTICATED',
    });
    return;
  }

  const db = getDatabase();
  const user = getPublicUserById(db, payload.uid);
  if (!user || user.account_status !== 'active' || user.role !== payload.role) {
    revokeSessionToken(token);
    clearSessionCookie(req, res);
    res.status(401).json({
      error: 'Session is no longer active.',
      code: 'SESSION_INVALID',
    });
    return;
  }

  req.authUser = user;
  next();
}

export function requireRoles(...allowedRoles: SrsRoleValue[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({
        error: 'Authentication required.',
        code: 'UNAUTHENTICATED',
      });
      return;
    }

    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({
        error: 'You do not have permission to access this resource.',
        code: 'FORBIDDEN_ROLE',
        requiredRoles: allowedRoles,
        actualRole: req.authUser.role,
      });
      return;
    }

    next();
  };
}

export function requireSameOriginOrHeader(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }

  const customHeader = req.headers['x-requested-with'];
  if (typeof customHeader === 'string' && customHeader.trim() === 'PothSheba-SPA') {
    next();
    return;
  }

  const origin = req.headers.origin;
  const hostHeader = (req.headers['x-forwarded-host'] || req.headers.host || '')
    .toString()
    .split(',')[0]
    .trim();

  if (typeof origin === 'string' && hostHeader) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === hostHeader) {
        next();
        return;
      }
    } catch {
      // Invalid Origin header; reject below
    }
  }

  res.status(403).json({
    error: 'Cross-origin state-changing request rejected.',
    code: 'CSRF_ORIGIN_MISMATCH',
  });
}
