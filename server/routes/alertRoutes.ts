import { Router } from 'express';
import {
  evaluateAlertsHandler,
  listAlertsHandler,
  markAlertReadHandler,
  markAllAlertsReadHandler,
} from '../controllers/alertController.ts';
import {
  requireAuth,
  requireRoles,
  requireSameOriginOrHeader,
} from '../middleware/authMiddleware.ts';
import { ALERT_EVALUATE_ROLES } from '../services/alertService.ts';

export const alertRouter = Router();

alertRouter.get('/alerts', requireAuth, listAlertsHandler);

alertRouter.patch(
  '/alerts/:alertId/read',
  requireAuth,
  requireSameOriginOrHeader,
  markAlertReadHandler
);

alertRouter.post(
  '/alerts/read-all',
  requireAuth,
  requireSameOriginOrHeader,
  markAllAlertsReadHandler
);

alertRouter.post(
  '/alerts/evaluate',
  requireAuth,
  requireRoles(...ALERT_EVALUATE_ROLES),
  requireSameOriginOrHeader,
  evaluateAlertsHandler
);
