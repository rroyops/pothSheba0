import { Router } from 'express';
import {
  bootstrapAdminHandler,
  getBootstrapStatusHandler,
  getMeHandler,
  getSessionHandler,
  loginHandler,
  logoutHandler,
  signUpHandler,
} from '../controllers/authController.ts';
import {
  createRateLimiters,
  type RateLimiterSet,
} from '../middleware/rateLimitMiddleware.ts';
import { requireAuth, requireSameOriginOrHeader } from '../middleware/authMiddleware.ts';

export function createAuthRouter(limiters: RateLimiterSet = createRateLimiters()): Router {
  const router = Router();

  router.get('/auth/bootstrap-status', getBootstrapStatusHandler);
  router.get('/auth/session', getSessionHandler);
  router.post(
    '/auth/bootstrap-admin',
    requireSameOriginOrHeader,
    limiters.passwordOps,
    bootstrapAdminHandler
  );
  router.post('/auth/signup', requireSameOriginOrHeader, limiters.signup, signUpHandler);
  router.post('/auth/login', requireSameOriginOrHeader, limiters.login, loginHandler);
  router.post('/auth/logout', requireSameOriginOrHeader, logoutHandler);
  router.get('/auth/me', requireAuth, getMeHandler);

  return router;
}

export const authRouter = createAuthRouter();
