import { Router } from 'express';
import {
  getHazardMonitorHandler,
  getSmartMapHandler,
  getWaterloggingMonitorHandler,
} from '../controllers/mapMonitoringController.ts';
import { requireAuth, requireRoles } from '../middleware/authMiddleware.ts';
import { MONITORING_READ_ROLES } from '../services/monitoringService.ts';

export const mapMonitoringRouter = Router();

// Public-safe Smart Map visualization & filter endpoint (never returns reporter PII)
mapMonitoringRouter.get('/map/reports', getSmartMapHandler);

mapMonitoringRouter.get(
  '/monitoring/waterlogging',
  requireAuth,
  requireRoles(...MONITORING_READ_ROLES),
  getWaterloggingMonitorHandler
);

mapMonitoringRouter.get(
  '/monitoring/hazards',
  requireAuth,
  requireRoles(...MONITORING_READ_ROLES),
  getHazardMonitorHandler
);
