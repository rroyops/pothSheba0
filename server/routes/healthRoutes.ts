import { Router } from 'express';
import { healthCheckHandler } from '../controllers/healthController.ts';

export const healthRouter = Router();

healthRouter.get('/health', healthCheckHandler);
