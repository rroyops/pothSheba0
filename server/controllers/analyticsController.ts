import type { Request, Response } from 'express';
import { getDatabase } from '../db/connection.ts';
import {
  AnalyticsGovernanceError,
  getAnalyticsSummary,
} from '../services/analyticsGovernanceService.ts';

export async function getAnalyticsHandler(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHENTICATED' });
    return;
  }

  try {
    const db = getDatabase();
    const analytics = await getAnalyticsSummary(db, req.authUser, {
      date_from: typeof req.query.date_from === 'string' ? req.query.date_from : undefined,
      date_to: typeof req.query.date_to === 'string' ? req.query.date_to : undefined,
      category_id: typeof req.query.category_id === 'string' ? req.query.category_id : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      area: typeof req.query.area === 'string' ? req.query.area : undefined,
      granularity: typeof req.query.granularity === 'string' ? req.query.granularity : undefined,
    });
    res.status(200).json({ analytics });
  } catch (err) {
    if (err instanceof AnalyticsGovernanceError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    const message = err instanceof Error ? err.message : 'Analytics query failed.';
    res.status(500).json({ error: message, code: 'INTERNAL_ERROR' });
  }
}
