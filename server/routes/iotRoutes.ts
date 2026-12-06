import { Router } from 'express';
import {
  ingestReadingHandler,
  listReadingsHandler,
  listSensorsHandler,
  registerSensorHandler,
  seedSimulatedSensorsHandler,
  simulateTelemetryHandler,
  updateSensorStatusHandler,
} from '../controllers/iotController.ts';
import {
  createRateLimiters,
  type RateLimiterSet,
} from '../middleware/rateLimitMiddleware.ts';
import {
  requireAuth,
  requireRoles,
  requireSameOriginOrHeader,
} from '../middleware/authMiddleware.ts';
import { IOT_READ_ROLES, IOT_WRITE_ROLES } from '../services/iotService.ts';

export function createIotRouter(limiters: RateLimiterSet = createRateLimiters()): Router {
  const router = Router();

  router.get('/iot/sensors', requireAuth, requireRoles(...IOT_READ_ROLES), listSensorsHandler);

  router.post(
    '/iot/sensors',
    requireAuth,
    requireRoles(...IOT_WRITE_ROLES),
    requireSameOriginOrHeader,
    registerSensorHandler
  );

  router.patch(
    '/iot/sensors/:sensorId',
    requireAuth,
    requireRoles(...IOT_WRITE_ROLES),
    requireSameOriginOrHeader,
    updateSensorStatusHandler
  );

  router.post(
    '/iot/sensors/seed-simulated',
    requireAuth,
    requireRoles(...IOT_WRITE_ROLES),
    requireSameOriginOrHeader,
    seedSimulatedSensorsHandler
  );

  router.get('/iot/readings', requireAuth, requireRoles(...IOT_READ_ROLES), listReadingsHandler);

  router.post(
    '/iot/ingest',
    requireAuth,
    requireRoles(...IOT_WRITE_ROLES),
    requireSameOriginOrHeader,
    limiters.iot,
    ingestReadingHandler
  );

  router.post(
    '/iot/simulate',
    requireAuth,
    requireRoles(...IOT_WRITE_ROLES),
    requireSameOriginOrHeader,
    limiters.iot,
    simulateTelemetryHandler
  );

  return router;
}

export const iotRouter = createIotRouter();
