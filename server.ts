import crypto from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getServerConfig, isCorsOriginAllowed } from './server/config/env.ts';
import { closeDatabase, ensureDatabaseReady } from './server/db/connection.ts';
import {
  createRateLimiters,
  type RateLimitConfigOverrides,
} from './server/middleware/rateLimitMiddleware.ts';
import { createAdminRouter } from './server/routes/adminRoutes.ts';
import { createAiRouter } from './server/routes/aiRoutes.ts';
import { alertRouter } from './server/routes/alertRoutes.ts';
import { createAuthRouter } from './server/routes/authRoutes.ts';
import { foundationRouter } from './server/routes/foundationRoutes.ts';
import { healthRouter } from './server/routes/healthRoutes.ts';
import { createIotRouter } from './server/routes/iotRoutes.ts';
import { maintenanceRouter } from './server/routes/maintenanceRoutes.ts';
import { mapMonitoringRouter } from './server/routes/mapMonitoringRoutes.ts';
import { analyticsRouter } from './server/routes/analyticsRoutes.ts';
import { dashboardRouter } from './server/routes/dashboardRoutes.ts';
import { rbacRouter } from './server/routes/rbacRoutes.ts';
import { reportRouter } from './server/routes/reportRoutes.ts';
import { runWithCorrelationContext } from './server/security/governanceAudit.ts';

export interface CreateApiAppOptions {
  rateLimits?: RateLimitConfigOverrides;
}

function isSameHostOrigin(origin: string, req: Request): boolean {
  const hostHeader = (req.headers['x-forwarded-host'] || req.headers.host || '')
    .toString()
    .split(',')[0]
    .trim();
  if (!hostHeader) {
    return false;
  }
  try {
    return new URL(origin).host === hostHeader;
  } catch {
    return false;
  }
}

export function createApiApp(options?: CreateApiAppOptions): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((req: Request, _res: Response, next: NextFunction) => {
    const reqWithFlag = req as Request & { _body?: boolean };
    if (req.body !== undefined && req.readableEnded && !reqWithFlag._body) {
      reqWithFlag._body = true;
    }
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  app.use((req: Request, res: Response, next: NextFunction) => {
    const incomingHeader = req.headers['x-request-id'];
    const rawId =
      typeof incomingHeader === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(incomingHeader.trim())
        ? incomingHeader.trim()
        : `req_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    res.setHeader('X-Request-Id', rawId);
    runWithCorrelationContext(rawId, () => next());
  });

  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const requestOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    if (requestOrigin) {
      res.setHeader('Vary', 'Origin');
      const config = getServerConfig();
      const allowed =
        isSameHostOrigin(requestOrigin, req) ||
        isCorsOriginAllowed(requestOrigin, config.corsAllowedOrigins);

      if (allowed) {
        res.setHeader('Access-Control-Allow-Origin', requestOrigin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, X-Requested-With, X-Request-Id'
        );
        res.setHeader('Access-Control-Max-Age', '86400');
      } else if (req.method.toUpperCase() === 'OPTIONS') {
        res.status(403).json({
          error: 'CORS origin not allowed.',
          code: 'CORS_FORBIDDEN',
        });
        return;
      }
    }

    if (req.method.toUpperCase() === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    next();
  });

  app.use('/api', async (_req: Request, _res: Response, next: NextFunction) => {
    try {
      await ensureDatabaseReady();
      next();
    } catch (err) {
      next(err);
    }
  });

  const rateLimiters = createRateLimiters(options?.rateLimits);

  app.use('/api', healthRouter);
  app.use('/api', foundationRouter);
  app.use('/api', createAuthRouter(rateLimiters));
  app.use('/api', createAdminRouter(rateLimiters));
  app.use('/api', rbacRouter);
  app.use('/api', reportRouter);
  app.use('/api', createIotRouter(rateLimiters));
  app.use('/api', createAiRouter(rateLimiters));
  app.use('/api', mapMonitoringRouter);
  app.use('/api', alertRouter);
  app.use('/api', maintenanceRouter);
  app.use('/api', analyticsRouter);
  app.use('/api', dashboardRouter);

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const httpErr = err as { status?: number; type?: string };
    if (
      err instanceof SyntaxError &&
      (httpErr.status === 400 || httpErr.type === 'entity.parse.failed')
    ) {
      res.status(400).json({ error: 'Malformed JSON request body.', code: 'INVALID_JSON' });
      return;
    }

    const isProd = (process.env.NODE_ENV ?? 'development').trim() === 'production';
    const message =
      !isProd && err instanceof Error ? err.message : 'Internal server error';
    if (err instanceof Error) {
      console.error('[PothSheba API Error]', err.message);
    }
    res.status(500).json({ error: message, code: 'INTERNAL_ERROR' });
  });

  return app;
}

async function startServer(): Promise<void> {
  const config = getServerConfig();
  await ensureDatabaseReady();

  const app = createApiApp();

  if (!config.isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(`PothSheba server listening on http://0.0.0.0:${config.port}`);
  });

  const shutdown = () => {
    server.close(() => {
      void closeDatabase().finally(() => {
        process.exit(0);
      });
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntrypoint) {
  startServer().catch((err) => {
    console.error('Failed to start PothSheba server:', err);
    process.exit(1);
  });
}
