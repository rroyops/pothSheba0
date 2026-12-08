import type { IncomingMessage, ServerResponse } from 'node:http';
import { vercelApiHandler } from '../server/vercelHandler.ts';

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  if (!req.url || req.url === '/') {
    req.url = '/api';
  }
  // vercel.json rewrites /api/:path* to this function as /api?path=<segment/path>.
  // If the runtime exposes only the rewritten URL, rebuild the original /api/<path> URL.
  const parsed = new URL(req.url, 'http://localhost');
  const forwardedPath = parsed.searchParams.get('path');
  if (parsed.pathname === '/api' && forwardedPath) {
    parsed.searchParams.delete('path');
    const query = parsed.searchParams.toString();
    req.url = `/api/${forwardedPath.replace(/^\/+/, '')}${query ? `?${query}` : ''}`;
  }
  await vercelApiHandler(req, res);
}