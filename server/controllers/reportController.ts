import type { Request, Response } from 'express';
import { getServerConfig } from '../config/env.ts';
import { getDatabase } from '../db/connection.ts';
import {
  attachEvidenceToReport,
  createReportWithEvidence,
  getAuthorizedEvidenceFile,
  getReportDetailById,
  listAccessibleReports,
  listCategories,
  recordReportStatusChange,
  ReportServiceError,
  type UploadedEvidenceInput,
} from '../services/reportService.ts';

function handleReportError(res: Response, err: unknown): void {
  if (err instanceof ReportServiceError) {
    res.status(err.status).json({
      error: err.message,
      code: err.code,
      ...(err.issues ? { issues: err.issues } : {}),
    });
    return;
  }
  const message = err instanceof Error ? err.message : 'Report operation failed.';
  res.status(500).json({ error: message, code: 'INTERNAL_ERROR' });
}

function extractUploadedFiles(req: Request): UploadedEvidenceInput[] {
  const rawFiles = (req as Request & { files?: Express.Multer.File[] }).files;
  if (!Array.isArray(rawFiles)) {
    return [];
  }
  return rawFiles.map((f) => ({
    mimetype: f.mimetype,
    buffer: f.buffer,
  }));
}

export async function listCategoriesHandler(_req: Request, res: Response): Promise<void> {
  try {
    const db = getDatabase();
    const categories = await listCategories(db);
    res.status(200).json({ categories });
  } catch (err) {
    handleReportError(res, err);
  }
}

export async function createReportHandler(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHENTICATED' });
    return;
  }

  try {
    const config = getServerConfig();
    const db = getDatabase();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const files = extractUploadedFiles(req);

    const report = await createReportWithEvidence(
      db,
      config.uploadsDir,
      req.authUser,
      {
        title: body.title,
        description: body.description,
        category_id: body.category_id,
        latitude: body.latitude,
        longitude: body.longitude,
        address: body.address,
        area_name: body.area_name,
      },
      files
    );

    res.status(201).json({ report });
  } catch (err) {
    handleReportError(res, err);
  }
}

export async function listReportsHandler(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHENTICATED' });
    return;
  }

  try {
    const db = getDatabase();
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const reports = await listAccessibleReports(db, req.authUser, q);
    res.status(200).json({ reports });
  } catch (err) {
    handleReportError(res, err);
  }
}

export async function getReportByIdHandler(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHENTICATED' });
    return;
  }

  try {
    const db = getDatabase();
    const reportId = typeof req.params.reportId === 'string' ? req.params.reportId : '';
    const report = await getReportDetailById(db, req.authUser, reportId);
    res.status(200).json({ report });
  } catch (err) {
    handleReportError(res, err);
  }
}

export async function attachEvidenceHandler(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHENTICATED' });
    return;
  }

  try {
    const config = getServerConfig();
    const db = getDatabase();
    const reportId = typeof req.params.reportId === 'string' ? req.params.reportId : '';
    const files = extractUploadedFiles(req);
    const evidence = await attachEvidenceToReport(db, config.uploadsDir, req.authUser, reportId, files);
    res.status(201).json({ evidence });
  } catch (err) {
    handleReportError(res, err);
  }
}

export async function downloadEvidenceHandler(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHENTICATED' });
    return;
  }

  try {
    const config = getServerConfig();
    const db = getDatabase();
    const reportId = typeof req.params.reportId === 'string' ? req.params.reportId : '';
    const evidenceId = typeof req.params.evidenceId === 'string' ? req.params.evidenceId : '';
    const file = await getAuthorizedEvidenceFile(
      db,
      config.uploadsDir,
      req.authUser,
      reportId,
      evidenceId
    );

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${file.downloadName}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(file.buffer);
  } catch (err) {
    handleReportError(res, err);
  }
}

export async function updateReportStatusHandler(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHENTICATED' });
    return;
  }

  try {
    const db = getDatabase();
    const reportId = typeof req.params.reportId === 'string' ? req.params.reportId : '';
    const body = (req.body ?? {}) as Record<string, unknown>;
    const report = await recordReportStatusChange(db, req.authUser, reportId, body.status, body.remarks);
    res.status(200).json({ report });
  } catch (err) {
    handleReportError(res, err);
  }
}
