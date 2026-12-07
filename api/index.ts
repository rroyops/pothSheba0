import type { IncomingMessage, ServerResponse } from 'node:http';
import { vercelApiHandler } from '../server/vercelHandler.ts';

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  if (!req.url || req.url === '/') {
    req.url = '/api';
  }
  await vercelApiHandler(req, res);
}
