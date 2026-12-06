import { Router } from 'express';
import {
  createUserByAdminHandler,
  listAdminAuditHistoryHandler,
  listUsersHandler,
  updateUserByAdminHandler,
} from '../controllers/adminController.ts';
import {
  createRateLimiters,
  type RateLimiterSet,
} from '../middleware/rateLimitMiddleware.ts';
import {
  requireAuth,
  requireRoles,
  requireSameOriginOrHeader,
} from '../middleware/authMiddleware.ts';

export function createAdminRouter(limiters: RateLimiterSet = createRateLimiters()): Router {
  const router = Router();

  router.use('/admin', requireAuth, requireRoles('administrator'), requireSameOriginOrHeader);
  router.get('/admin/users', listUsersHandler);
  router.post('/admin/users', limiters.passwordOps, createUserByAdminHandler);
  router.patch('/admin/users/:userId', updateUserByAdminHandler);
  router.get('/admin/audit-history', listAdminAuditHistoryHandler);

  return router;
}

export const adminRouter = createAdminRouter();
