import type { Request, Response } from 'express';
import { getDatabase } from '../db/connection.ts';
import { getDatabaseHealth } from '../services/systemService.ts';

export async function healthCheckHandler(_req: Request, res: Response): Promise<void> {
  try {
    const db = getDatabase();
    const dbHealth = await getDatabaseHealth(db);
    const healthy = dbHealth.connected && dbHealth.missingTables.length === 0;

    res.status(healthy ? 200 : 503).json({
      status: healthy ? 'ok' : 'degraded',
      service: 'pothsheba-api',
      timestamp: new Date().toISOString(),
      database: dbHealth,
    });
  } catch (error) {
    res.status(503).json({
      status: 'error',
      service: 'pothsheba-api',
      timestamp: new Date().toISOString(),
      error: error instanceof Error ? error.message : 'Database unavailable',
    });
  }
}
