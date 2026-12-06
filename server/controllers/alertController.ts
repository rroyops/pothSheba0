import type { NextFunction, Request, Response } from 'express';
import { getDatabase } from '../db/connection.ts';
import {
  AlertServiceError,
  evaluateAlertsForReport,
  listUserAlerts,
  markAlertReadState,
  markAllAlertsRead,
} from '../services/alertService.ts';

function handleAlertError(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof AlertServiceError) {
    res.status(err.status).json({
      error: err.message,
      code: err.code,
    });
    return;
  }
  next(err);
}

export function listAlertsHandler(req: Request, res: Response, next: NextFunction): void {
  try {
    const db = getDatabase();
    const unreadOnly = req.query.unread_only === 'true' || req.query.unread_only === '1';
    const alertType = typeof req.query.alert_type === 'string' ? req.query.alert_type : undefined;
    const limitRaw = typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : 60;
    const result = listUserAlerts(db, req.authUser!, {
      unread_only: unreadOnly,
      alert_type: alertType,
      limit: limitRaw,
    });
    res.status(200).json(result);
  } catch (err) {
    handleAlertError(err, res, next);
  }
}

export function markAlertReadHandler(req: Request, res: Response, next: NextFunction): void {
  try {
    const db = getDatabase();
    const alertId = typeof req.params.alertId === 'string' ? req.params.alertId : '';
    const body = (req.body ?? {}) as Record<string, unknown>;
    const isRead = body.is_read === false ? false : true;
    const result = markAlertReadState(db, req.authUser!, alertId, isRead);
    res.status(200).json(result);
  } catch (err) {
    handleAlertError(err, res, next);
  }
}

export function markAllAlertsReadHandler(req: Request, res: Response, next: NextFunction): void {
  try {
    const db = getDatabase();
    const result = markAllAlertsRead(db, req.authUser!);
    res.status(200).json(result);
  } catch (err) {
    handleAlertError(err, res, next);
  }
}

export function evaluateAlertsHandler(req: Request, res: Response, next: NextFunction): void {
  try {
    const db = getDatabase();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const reportId = typeof body.report_id === 'string' ? body.report_id : '';
    const result = evaluateAlertsForReport(db, req.authUser!, reportId);
    res.status(200).json(result);
  } catch (err) {
    handleAlertError(err, res, next);
  }
}
