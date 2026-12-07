import type { NextFunction, Request, Response } from 'express';
import { getConfiguredGeminiApiKey } from '../config/env.ts';
import { getDatabase } from '../db/connection.ts';
import {
  AIAnalysisServiceError,
  analyzeRoadProblemReport,
  listAIAnalyses,
  listAnalysisReportCandidates,
} from '../services/aiAnalysisService.ts';

function handleAIError(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof AIAnalysisServiceError) {
    res.status(err.status).json({
      error: err.message,
      code: err.code,
    });
    return;
  }
  next(err);
}

export function getAIStatusHandler(_req: Request, res: Response): void {
  res.status(200).json({
    geminiConfigured: getConfiguredGeminiApiKey() !== null,
    model: 'gemini-4-hydrogen',
  });
}

export async function listReportCandidatesHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const db = getDatabase();
    const reports = await listAnalysisReportCandidates(db, req.authUser!);
    res.status(200).json({ reports });
  } catch (err) {
    handleAIError(err, res, next);
  }
}

export async function listAIAnalysesHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const db = getDatabase();
    const reportId = typeof req.query.report_id === 'string' ? req.query.report_id : undefined;
    const analyses = await listAIAnalyses(db, req.authUser!, reportId);
    res.status(200).json({ analyses });
  } catch (err) {
    handleAIError(err, res, next);
  }
}

export async function analyzeReportHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const db = getDatabase();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const analysis = await analyzeRoadProblemReport(db, req.authUser!, {
      report_id: body.report_id,
      reading_id: body.reading_id,
      force: body.force === true,
    });
    res.status(analysis.reused_existing ? 200 : 201).json({ analysis });
  } catch (err) {
    handleAIError(err, res, next);
  }
}
