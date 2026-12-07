import type { IncomingMessage, ServerResponse } from 'node:http';
import type express from 'express';
import { createApiApp } from '../server.ts';

let cachedApiApp: express.Express | null = null;

function getCachedApiApp(): express.Express {
  if (!cachedApiApp) {
    cachedApiApp = createApiApp();
  }
  return cachedApiApp;
}

export async function vercelApiHandler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const rawUrl = req.url ?? '/';
  if (rawUrl === '/' || rawUrl === '') {
    req.url = '/api';
  } else if (!rawUrl.startsWith('/api')) {
    req.url = rawUrl.startsWith('/') ? `/api${rawUrl}` : `/api/${rawUrl}`;
  }

  const app = getCachedApiApp();
  await new Promise<void>((resolve, reject) => {
    res.once('finish', () => resolve());
    res.once('close', () => resolve());
    app(req as unknown as express.Request, res as unknown as express.Response, (err?: unknown) => {
      if (err) {
        reject(err);
      } else {
        resolve();
      }
    });
  });
}
