import { Router } from 'express';
import {
  getSchemaHandler,
  validateCoordinatesHandler,
  validateReportHandler,
} from '../controllers/foundationController.ts';

export const foundationRouter = Router();

foundationRouter.get('/foundation/schema', getSchemaHandler);
foundationRouter.post('/foundation/validate/coordinates', validateCoordinatesHandler);
foundationRouter.post('/foundation/validate/report', validateReportHandler);
