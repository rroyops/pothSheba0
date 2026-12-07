import type { Request, Response } from 'express';
import { getDatabase } from '../db/connection.ts';
import {
  createMaintenanceAssignment,
  getAuthorityReviewDetail,
  listAssignableMaintenanceTeams,
  listAuthorityReviewReports,
  listMaintenanceAssignments,
  MaintenanceServiceError,
  submitMaintenanceUpdate,
  updateReportDetailsByAuthority,
  verifyReportResolution,
} from '../services/maintenanceService.ts';
import {
  recordReportStatusChange,
  ReportServiceError,
} from '../services/reportService.ts';

function handleMaintenanceError(res: Response, err: unknown): void {
  if (err instanceof MaintenanceServiceError || err instanceof ReportServiceError) {
    res.status(err.status).json({
      error: err.message,
      code: err.code,
      ...(err.issues ? { issues: err.issues } : {}),
    });
    return;
  }
  const message = err instanceof Error ? err.message : 'Workflow operation failed.';
  res.status(500).json({ error: message, code: 'INTERNAL_ERROR' });
}

export async function listAuthorityReportsHandler(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHENTICATED' });
    return;
  }

  try {
    const db = getDatabase();
    const reports = await listAuthorityReviewReports(db, req.authUser, {
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      category_id: typeof req.query.category_id === 'string' ? req.query.category_id : undefined,
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
    });
    res.status(200).json({ reports });
  } catch (err) {
    handleMaintenanceError(res, err);
  }
}

export async function getAuthorityReportDetailHandler(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHENTICATED' });
    return;
  }

  try {
    const db = getDatabase();
    const reportId = typeof req.params.reportId === 'string' ? req.params.reportId : '';
    const detail = await getAuthorityReviewDetail(db, req.authUser, reportId);
    res.status(200).json({ detail });
  } catch (err) {
    handleMaintenanceError(res, err);
  }
}

export async function updateAuthorityReportDetailsHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHENTICATED' });
    return;
  }

  try {
    const db = getDatabase();
    const reportId = typeof req.params.reportId === 'string' ? req.params.reportId : '';
    const body = (req.body ?? {}) as Record<string, unknown>;
    const detail = await updateReportDetailsByAuthority(db, req.authUser, reportId, {
      title: body.title,
      description: body.description,
      category_id: body.category_id,
      address: body.address,
      area_name: body.area_name,
      remarks: body.remarks,
    });
    res.status(200).json({ detail });
  } catch (err) {
    handleMaintenanceError(res, err);
  }
}

export async function updateAuthorityReportStatusHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHENTICATED' });
    return;
  }

  try {
    const db = getDatabase();
    const reportId = typeof req.params.reportId === 'string' ? req.params.reportId : '';
    const body = (req.body ?? {}) as Record<string, unknown>;
    await recordReportStatusChange(db, req.authUser, reportId, body.status, body.remarks);
    const detail = await getAuthorityReviewDetail(db, req.authUser, reportId);
    res.status(200).json({ detail });
  } catch (err) {
    handleMaintenanceError(res, err);
  }
}

export async function verifyAuthorityResolutionHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHENTICATED' });
    return;
  }

  try {
    const db = getDatabase();
    const reportId = typeof req.params.reportId === 'string' ? req.params.reportId : '';
    const body = (req.body ?? {}) as Record<string, unknown>;
    const detail = await verifyReportResolution(db, req.authUser, reportId, {
      decision: body.decision,
      remarks: body.remarks,
    });
    res.status(200).json({ detail });
  } catch (err) {
    handleMaintenanceError(res, err);
  }
}

export async function listMaintenanceTeamsHandler(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHENTICATED' });
    return;
  }

  try {
    const db = getDatabase();
    const teams = await listAssignableMaintenanceTeams(db, req.authUser);
    res.status(200).json({ teams });
  } catch (err) {
    handleMaintenanceError(res, err);
  }
}

export async function listMaintenanceAssignmentsHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHENTICATED' });
    return;
  }

  try {
    const db = getDatabase();
    const assignments = await listMaintenanceAssignments(db, req.authUser, {
      assignment_status:
        typeof req.query.assignment_status === 'string'
          ? req.query.assignment_status
          : undefined,
    });
    res.status(200).json({ assignments });
  } catch (err) {
    handleMaintenanceError(res, err);
  }
}

export async function createMaintenanceAssignmentHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHENTICATED' });
    return;
  }

  try {
    const db = getDatabase();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const assignment = await createMaintenanceAssignment(db, req.authUser, {
      report_id: body.report_id,
      assigned_to: body.assigned_to,
      due_date: body.due_date,
      remarks: body.remarks,
    });
    res.status(201).json({ assignment });
  } catch (err) {
    handleMaintenanceError(res, err);
  }
}

export async function submitMaintenanceUpdateHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHENTICATED' });
    return;
  }

  try {
    const db = getDatabase();
    const assignmentId = typeof req.params.assignmentId === 'string' ? req.params.assignmentId : '';
    const body = (req.body ?? {}) as Record<string, unknown>;
    const assignment = await submitMaintenanceUpdate(db, req.authUser, assignmentId, {
      update_type: body.update_type,
      remarks: body.remarks,
    });
    res.status(201).json({ assignment });
  } catch (err) {
    handleMaintenanceError(res, err);
  }
}
