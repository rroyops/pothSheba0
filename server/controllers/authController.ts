import type { Request, Response } from 'express';
import { getDatabase } from '../db/connection.ts';
import {
  clearSessionCookie,
  createSessionToken,
  parseCookieHeader,
  revokeSessionToken,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  verifySessionToken,
} from '../security/session.ts';
import {
  AuthServiceError,
  authenticateUser,
  bootstrapFirstAdministrator,
  getPublicUserById,
  needsAdminBootstrap,
  registerCitizen,
} from '../services/authService.ts';
import { validateLoginPayload, validateSignUpPayload } from '../validation/validators.ts';

function handleAuthError(res: Response, err: unknown): void {
  if (err instanceof AuthServiceError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  const message = err instanceof Error ? err.message : 'Authentication operation failed.';
  res.status(500).json({ error: message, code: 'INTERNAL_ERROR' });
}

export function getBootstrapStatusHandler(_req: Request, res: Response): void {
  const db = getDatabase();
  res.status(200).json({
    needsAdminBootstrap: needsAdminBootstrap(db),
  });
}

export function bootstrapAdminHandler(req: Request, res: Response): void {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const validation = validateSignUpPayload({
    full_name: body.full_name,
    email: body.email,
    phone: body.phone,
    password: body.password,
  });

  if (!validation.valid) {
    res.status(400).json({
      error: 'Validation failed.',
      code: 'VALIDATION_ERROR',
      issues: validation.issues,
    });
    return;
  }

  try {
    const existingToken = parseCookieHeader(req.headers.cookie, SESSION_COOKIE_NAME);
    revokeSessionToken(existingToken);

    const db = getDatabase();
    const user = bootstrapFirstAdministrator(db, {
      full_name: String(body.full_name),
      email: String(body.email),
      phone: String(body.phone),
      password: String(body.password),
    });

    const token = createSessionToken(user.user_id, user.role);
    setSessionCookie(req, res, token);
    res.status(201).json({ user });
  } catch (err) {
    handleAuthError(res, err);
  }
}

export function signUpHandler(req: Request, res: Response): void {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const validation = validateSignUpPayload({
    full_name: body.full_name,
    email: body.email,
    phone: body.phone,
    password: body.password,
  });

  if (!validation.valid) {
    res.status(400).json({
      error: 'Validation failed.',
      code: 'VALIDATION_ERROR',
      issues: validation.issues,
    });
    return;
  }

  try {
    const db = getDatabase();
    const user = registerCitizen(db, {
      full_name: String(body.full_name),
      email: String(body.email),
      phone: String(body.phone),
      password: String(body.password),
      requestedRole: body.role,
    });

    // Prevent session fixation by revoking any prior cookie and issuing a fresh session ID
    const existingToken = parseCookieHeader(req.headers.cookie, SESSION_COOKIE_NAME);
    revokeSessionToken(existingToken);

    const token = createSessionToken(user.user_id, user.role);
    setSessionCookie(req, res, token);
    res.status(201).json({ user });
  } catch (err) {
    handleAuthError(res, err);
  }
}

export function loginHandler(req: Request, res: Response): void {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const validation = validateLoginPayload({
    email: body.email,
    password: body.password,
  });

  if (!validation.valid) {
    res.status(400).json({
      error: 'Validation failed.',
      code: 'VALIDATION_ERROR',
      issues: validation.issues,
    });
    return;
  }

  try {
    const db = getDatabase();
    const user = authenticateUser(db, String(body.email), String(body.password));

    // Rotate session ID on every login to prevent session fixation
    const existingToken = parseCookieHeader(req.headers.cookie, SESSION_COOKIE_NAME);
    revokeSessionToken(existingToken);

    const token = createSessionToken(user.user_id, user.role);
    setSessionCookie(req, res, token);
    res.status(200).json({ user });
  } catch (err) {
    handleAuthError(res, err);
  }
}

export function logoutHandler(req: Request, res: Response): void {
  const existingToken = parseCookieHeader(req.headers.cookie, SESSION_COOKIE_NAME);
  revokeSessionToken(existingToken);
  clearSessionCookie(req, res);
  res.status(200).json({ ok: true });
}

export function getSessionHandler(req: Request, res: Response): void {
  const token = parseCookieHeader(req.headers.cookie, SESSION_COOKIE_NAME);
  const payload = verifySessionToken(token);
  if (!payload) {
    if (token) {
      clearSessionCookie(req, res);
    }
    res.status(200).json({ authenticated: false, user: null });
    return;
  }

  const db = getDatabase();
  const user = getPublicUserById(db, payload.uid);
  if (!user || user.account_status !== 'active' || user.role !== payload.role) {
    revokeSessionToken(token);
    clearSessionCookie(req, res);
    res.status(200).json({ authenticated: false, user: null });
    return;
  }

  res.status(200).json({ authenticated: true, user });
}

export function getMeHandler(req: Request, res: Response): void {
  res.status(200).json({ user: req.authUser });
}
