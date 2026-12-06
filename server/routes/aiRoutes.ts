import { Router } from 'express';
import {
  analyzeReportHandler,
  getAIStatusHandler,
  listAIAnalysesHandler,
  listReportCandidatesHandler,
} from '../controllers/aiController.ts';
import {
  createRateLimiters,
  type RateLimiterSet,
} from '../middleware/rateLimitMiddleware.ts';
import {
  requireAuth,
  requireRoles,
  requireSameOriginOrHeader,
} from '../middleware/authMiddleware.ts';
import { AI_READ_ROLES, AI_TRIGGER_ROLES } from '../services/aiAnalysisService.ts';

export function createAiRouter(limiters: RateLimiterSet = createRateLimiters()): Router {
  const router = Router();

  router.get('/ai/status', requireAuth, requireRoles(...AI_READ_ROLES), getAIStatusHandler);

  router.get(
    '/ai/report-candidates',
    requireAuth,
    requireRoles(...AI_READ_ROLES),
    listReportCandidatesHandler
  );

  router.get('/ai/analyses', requireAuth, requireRoles(...AI_READ_ROLES), listAIAnalysesHandler);

  router.post(
    '/ai/analyze',
    requireAuth,
    requireRoles(...AI_TRIGGER_ROLES),
    requireSameOriginOrHeader,
    limiters.ai,
    analyzeReportHandler
  );

  return router;
}

export const aiRouter = createAiRouter();
