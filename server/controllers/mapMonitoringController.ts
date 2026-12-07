import type { NextFunction, Request, Response } from 'express';
import { getDatabase } from '../db/connection.ts';
import {
  getHazardMonitorData,
  getSmartMapData,
  getWaterloggingMonitorData,
  MonitoringServiceError,
} from '../services/monitoringService.ts';

function handleMonitoringError(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof MonitoringServiceError) {
    res.status(err.status).json({
      error: err.message,
      code: err.code,
    });
    return;
  }
  next(err);
}

export async function getSmartMapHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const db = getDatabase();
    const data = await getSmartMapData(db, {
      category_id: typeof req.query.category_id === 'string' ? req.query.category_id : undefined,
      severity: typeof req.query.severity === 'string' ? req.query.severity : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      area: typeof req.query.area === 'string' ? req.query.area : undefined,
      date_from: typeof req.query.date_from === 'string' ? req.query.date_from : undefined,
      date_to: typeof req.query.date_to === 'string' ? req.query.date_to : undefined,
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
    });
    res.status(200).json(data);
  } catch (err) {
    handleMonitoringError(err, res, next);
  }
}

export async function getWaterloggingMonitorHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const db = getDatabase();
    const data = await getWaterloggingMonitorData(db, req.authUser!, {
      severity: typeof req.query.severity === 'string' ? req.query.severity : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
    });
    res.status(200).json(data);
  } catch (err) {
    handleMonitoringError(err, res, next);
  }
}

export async function getHazardMonitorHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const db = getDatabase();
    const data = await getHazardMonitorData(db, req.authUser!, {
      category_id: typeof req.query.category_id === 'string' ? req.query.category_id : undefined,
      severity: typeof req.query.severity === 'string' ? req.query.severity : undefined,
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
    });
    res.status(200).json(data);
  } catch (err) {
    handleMonitoringError(err, res, next);
  }
}
