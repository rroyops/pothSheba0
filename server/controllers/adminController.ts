import type { Request, Response } from 'express';
import { getDatabase } from '../db/connection.ts';
import {
  AuthServiceError,
  createUserByAdmin,
  listAdminUsersDirectory,
  updateUserByAdmin,
} from '../services/authService.ts';
import { validateSignUpPayload } from '../validation/validators.ts';
import {
  AnalyticsGovernanceError,
  listAdminAuditHistory,
} from '../services/analyticsGovernanceService.ts';

function handleAdminError(res: Response, err: unknown): void {
  if (err instanceof AuthServiceError || err instanceof AnalyticsGovernanceError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  const message = err instanceof Error ? err.message : 'Administration operation failed.';
  res.status(500).json({ error: message, code: 'INTERNAL_ERROR' });
}

export async function listUsersHandler(req: Request, res: Response): Promise<void> {
  try {
    const db = getDatabase();
    const pageRaw = typeof req.query.page === 'string' ? Number(req.query.page) : undefined;
    const pageSizeRaw =
      typeof req.query.page_size === 'string' ? Number(req.query.page_size) : undefined;

    const result = await listAdminUsersDirectory(db, {
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      role: typeof req.query.role === 'string' ? req.query.role : undefined,
      account_status:
        typeof req.query.account_status === 'string' ? req.query.account_status : undefined,
      sort: typeof req.query.sort === 'string' ? req.query.sort : undefined,
      page: Number.isFinite(pageRaw) ? pageRaw : undefined,
      page_size: Number.isFinite(pageSizeRaw) ? pageSizeRaw : undefined,
    });
    res.status(200).json(result);
  } catch (err) {
    handleAdminError(res, err);
  }
}

export async function createUserByAdminHandler(req: Request, res: Response): Promise<void> {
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
    const user = await createUserByAdmin(
      db,
      {
        full_name: String(body.full_name),
        email: String(body.email),
        phone: String(body.phone),
        password: String(body.password),
        role: body.role,
        account_status: body.account_status,
      },
      req.authUser
    );
    res.status(201).json({ user });
  } catch (err) {
    handleAdminError(res, err);
  }
}

export async function updateUserByAdminHandler(req: Request, res: Response): Promise<void> {
  const userId = typeof req.params.userId === 'string' ? req.params.userId.trim() : '';
  if (!userId) {
    res.status(400).json({ error: 'Target userId is required.', code: 'INVALID_USER_ID' });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  if (body.role === undefined && body.account_status === undefined) {
    res.status(400).json({
      error: 'Provide role or account_status to update.',
      code: 'EMPTY_UPDATE',
    });
    return;
  }

  try {
    const db = getDatabase();
    const actingAdminId = req.authUser?.user_id ?? '';
    const user = await updateUserByAdmin(
      db,
      userId,
      actingAdminId,
      {
        role: body.role,
        account_status: body.account_status,
      },
      req.authUser
    );
    res.status(200).json({ user });
  } catch (err) {
    handleAdminError(res, err);
  }
}

export async function listAdminAuditHistoryHandler(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHENTICATED' });
    return;
  }

  try {
    const db = getDatabase();
    const limitRaw = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
    const audit = await listAdminAuditHistory(db, req.authUser, {
      report_id: typeof req.query.report_id === 'string' ? req.query.report_id : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      role: typeof req.query.role === 'string' ? req.query.role : undefined,
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      source: typeof req.query.source === 'string' ? req.query.source : undefined,
      action_type:
        typeof req.query.action_type === 'string' ? req.query.action_type : undefined,
      limit: Number.isFinite(limitRaw) ? limitRaw : undefined,
    });
    res.status(200).json(audit);
  } catch (err) {
    handleAdminError(res, err);
  }
}
