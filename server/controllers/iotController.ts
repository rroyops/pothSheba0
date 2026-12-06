import type { NextFunction, Request, Response } from 'express';
import { getDatabase } from '../db/connection.ts';
import {
  generateSimulatedTelemetry,
  ingestSensorReading,
  IoTServiceError,
  listSensorReadings,
  listSensors,
  registerSensor,
  seedSimulatedSensors,
  updateSensorStatus,
} from '../services/iotService.ts';

function handleIoTError(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof IoTServiceError) {
    res.status(err.status).json({
      error: err.message,
      code: err.code,
      ...(err.issues ? { issues: err.issues } : {}),
    });
    return;
  }
  next(err);
}

export function listSensorsHandler(req: Request, res: Response, next: NextFunction): void {
  try {
    const db = getDatabase();
    const sensors = listSensors(db, req.authUser!);
    res.status(200).json({ sensors });
  } catch (err) {
    handleIoTError(err, res, next);
  }
}

export function registerSensorHandler(req: Request, res: Response, next: NextFunction): void {
  try {
    const db = getDatabase();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const sensor = registerSensor(db, req.authUser!, {
      sensor_id: body.sensor_id,
      sensor_type: body.sensor_type,
      source_type: body.source_type,
      sensor_status: body.sensor_status,
      latitude: body.latitude,
      longitude: body.longitude,
      address: body.address,
      area_name: body.area_name,
    });
    res.status(201).json({ sensor });
  } catch (err) {
    handleIoTError(err, res, next);
  }
}

export function updateSensorStatusHandler(req: Request, res: Response, next: NextFunction): void {
  try {
    const db = getDatabase();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const sensorId = typeof req.params.sensorId === 'string' ? req.params.sensorId : '';
    const sensor = updateSensorStatus(db, req.authUser!, sensorId, body.sensor_status);
    res.status(200).json({ sensor });
  } catch (err) {
    handleIoTError(err, res, next);
  }
}

export function seedSimulatedSensorsHandler(req: Request, res: Response, next: NextFunction): void {
  try {
    const db = getDatabase();
    const result = seedSimulatedSensors(db, req.authUser!);
    res.status(201).json(result);
  } catch (err) {
    handleIoTError(err, res, next);
  }
}

export function ingestReadingHandler(req: Request, res: Response, next: NextFunction): void {
  try {
    const db = getDatabase();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const reading = ingestSensorReading(db, req.authUser!, {
      sensor_id: body.sensor_id,
      report_id: body.report_id,
      reading_id: body.reading_id,
      source_type: body.source_type,
      data_type: body.data_type,
      value: body.value,
      unit: body.unit,
      received_at: body.received_at,
      allow_duplicate: body.allow_duplicate === true,
    });
    res.status(201).json({ reading });
  } catch (err) {
    handleIoTError(err, res, next);
  }
}

export function simulateTelemetryHandler(req: Request, res: Response, next: NextFunction): void {
  try {
    const db = getDatabase();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const readings = generateSimulatedTelemetry(db, req.authUser!, {
      sensor_id: body.sensor_id,
      report_id: body.report_id,
    });
    res.status(201).json({
      simulated: true,
      telemetry_origin: 'SIMULATED',
      readings,
    });
  } catch (err) {
    handleIoTError(err, res, next);
  }
}

export function listReadingsHandler(req: Request, res: Response, next: NextFunction): void {
  try {
    const db = getDatabase();
    const sensorId = typeof req.query.sensor_id === 'string' ? req.query.sensor_id : undefined;
    const limitRaw = typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : 50;
    const readings = listSensorReadings(db, req.authUser!, {
      sensor_id: sensorId,
      limit: limitRaw,
    });
    res.status(200).json({ readings });
  } catch (err) {
    handleIoTError(err, res, next);
  }
}
