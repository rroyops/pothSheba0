import { Router } from 'express';
import {
  getDashboardChartsHandler,
  getDashboardOverviewHandler,
} from '../controllers/dashboardController.ts';
import { requireAuth, requireRoles } from '../middleware/authMiddleware.ts';
import { ALL_SRS_ROLES } from '../validation/validators.ts';

export const dashboardRouter = Router();

dashboardRouter.get(
  '/dashboard/overview',
  requireAuth,
  requireRoles(...ALL_SRS_ROLES),
  getDashboardOverviewHandler
);

dashboardRouter.get(
  '/dashboard/charts',
  requireAuth,
  requireRoles(...ALL_SRS_ROLES),
  getDashboardChartsHandler
);
