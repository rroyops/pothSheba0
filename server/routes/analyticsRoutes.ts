import { Router } from 'express';
import { ANALYTICS_VIEW_ROLES } from '../../shared/workflow.ts';
import { getAnalyticsHandler } from '../controllers/analyticsController.ts';
import { requireAuth, requireRoles } from '../middleware/authMiddleware.ts';

export const analyticsRouter = Router();

analyticsRouter.get(
  '/analytics',
  requireAuth,
  requireRoles(...ANALYTICS_VIEW_ROLES),
  getAnalyticsHandler
);
