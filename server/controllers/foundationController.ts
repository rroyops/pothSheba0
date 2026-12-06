import type { Request, Response } from 'express';
import { getDatabase } from '../db/connection.ts';
import { getSchemaInspection } from '../services/systemService.ts';
import { validateCoordinates, validateReportPayload } from '../validation/validators.ts';

export function getSchemaHandler(_req: Request, res: Response): void {
  const db = getDatabase();
  const inspection = getSchemaInspection(db);
  res.status(200).json({
    tableCount: inspection.tables.length,
    tables: inspection.tables,
  });
}

export function validateCoordinatesHandler(req: Request, res: Response): void {
  const body = (req.body ?? {}) as {
    latitude?: unknown;
    longitude?: unknown;
    requireBangladeshBounds?: unknown;
  };
  const lat = typeof body.latitude === 'number' ? body.latitude : Number(body.latitude);
  const lng = typeof body.longitude === 'number' ? body.longitude : Number(body.longitude);
  const requireBangladeshBounds = Boolean(body.requireBangladeshBounds);

  const result = validateCoordinates(lat, lng, { requireBangladeshBounds });
  res.status(result.valid ? 200 : 400).json(result);
}

export function validateReportHandler(req: Request, res: Response): void {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const result = validateReportPayload({
    title: typeof body.title === 'string' ? body.title : '',
    description: typeof body.description === 'string' ? body.description : '',
    category_id: typeof body.category_id === 'string' ? body.category_id : '',
    latitude: typeof body.latitude === 'number' ? body.latitude : Number(body.latitude),
    longitude: typeof body.longitude === 'number' ? body.longitude : Number(body.longitude),
    address: typeof body.address === 'string' ? body.address : '',
    area_name: typeof body.area_name === 'string' ? body.area_name : '',
  });
  res.status(result.valid ? 200 : 400).json(result);
}
