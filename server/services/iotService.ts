import crypto from 'node:crypto';
import {
  classifyHazardSensorLevel,
  thresholdLevelToSeverity,
} from '../../shared/monitoring.ts';
import type { AppDatabase } from '../db/types.ts';
import { appendGovernanceAuditLog } from '../security/governanceAudit.ts';
import {
  ALL_SENSOR_SOURCE_TYPES,
  ALL_SENSOR_STATUSES,
  validateSensorReadingPayload,
  validateSensorRegistrationPayload,
  type SensorSourceTypeValue,
  type SensorStatusValue,
  type SensorTypeValue,
  type SrsRoleValue,
} from '../validation/validators.ts';
import { dispatchAlertsForReport } from './alertService.ts';
import type { PublicUserAccount } from './authService.ts';

export class IoTServiceError extends Error {
  status: number;
  code: string;
  issues?: Array<{ field: string; code: string; message: string }>;

  constructor(
    status: number,
    code: string,
    message: string,
    issues?: Array<{ field: string; code: string; message: string }>
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.issues = issues;
  }
}

export const IOT_READ_ROLES: SrsRoleValue[] = [
  'iot_data_team',
  'administrator',
  'municipal_authority',
  'traffic_safety',
];

export const IOT_WRITE_ROLES: SrsRoleValue[] = ['iot_data_team', 'administrator'];

export type TelemetryOrigin = 'SIMULATED' | 'PHYSICAL_IOT' | 'EXTERNAL_API';

export interface SensorReadingDto {
  reading_id: string;
  sensor_id: string;
  report_id: string | null;
  data_type: string;
  value: number;
  unit: string;
  received_at: string;
  sensor_type: SensorTypeValue;
  source_type: SensorSourceTypeValue;
  is_simulated: boolean;
  telemetry_origin: TelemetryOrigin;
  area_name: string;
}

export interface IoTSensorDto {
  sensor_id: string;
  location_id: string;
  sensor_type: SensorTypeValue;
  source_type: SensorSourceTypeValue;
  sensor_status: SensorStatusValue;
  is_simulated: boolean;
  telemetry_origin: TelemetryOrigin;
  location: {
    latitude: number;
    longitude: number;
    address: string;
    area_name: string;
  };
  last_reading: {
    reading_id: string;
    data_type: string;
    value: number;
    unit: string;
    received_at: string;
  } | null;
}

export function getTelemetryOrigin(sourceType: SensorSourceTypeValue): TelemetryOrigin {
  if (sourceType === 'simulated_iot') return 'SIMULATED';
  if (sourceType === 'external_api') return 'EXTERNAL_API';
  return 'PHYSICAL_IOT';
}

interface RawSensorRow {
  sensor_id: string;
  location_id: string;
  sensor_type: SensorTypeValue;
  source_type: SensorSourceTypeValue;
  sensor_status: SensorStatusValue;
  latitude: number;
  longitude: number;
  address: string;
  area_name: string;
  last_reading_id: string | null;
  last_data_type: string | null;
  last_value: number | null;
  last_unit: string | null;
  last_received_at: string | null;
}

function mapRawSensor(row: RawSensorRow): IoTSensorDto {
  return {
    sensor_id: row.sensor_id,
    location_id: row.location_id,
    sensor_type: row.sensor_type,
    source_type: row.source_type,
    sensor_status: row.sensor_status,
    is_simulated: row.source_type === 'simulated_iot',
    telemetry_origin: getTelemetryOrigin(row.source_type),
    location: {
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      address: row.address,
      area_name: row.area_name,
    },
    last_reading:
      row.last_reading_id &&
      row.last_data_type &&
      row.last_value !== null &&
      row.last_unit &&
      row.last_received_at
        ? {
            reading_id: row.last_reading_id,
            data_type: row.last_data_type,
            value: Number(row.last_value),
            unit: row.last_unit,
            received_at: row.last_received_at,
          }
        : null,
  };
}

function validateDomainRangeForSensorType(sensorType: SensorTypeValue, value: number): string | null {
  switch (sensorType) {
    case 'water_depth':
      if (value < 0 || value > 500) {
        return 'water_depth readings must be between 0 and 500.';
      }
      return null;
    case 'road_vibration':
      if (value < 0 || value > 100) {
        return 'road_vibration readings must be between 0 and 100.';
      }
      return null;
    case 'traffic_density':
      if (value < 0 || value > 500) {
        return 'traffic_density readings must be between 0 and 500.';
      }
      return null;
    case 'visibility':
      if (value < 0 || value > 10000) {
        return 'visibility readings must be between 0 and 10000.';
      }
      return null;
    default:
      return null;
  }
}

export async function listSensors(
  db: AppDatabase,
  actor: PublicUserAccount
): Promise<IoTSensorDto[]> {
  if (!IOT_READ_ROLES.includes(actor.role)) {
    throw new IoTServiceError(403, 'FORBIDDEN_ROLE', 'Not authorized to view IoT sensors.');
  }

  const rows = await db.all<RawSensorRow>(
    `SELECT
       s.sensor_id,
       s.location_id,
       s.sensor_type,
       s.source_type,
       s.sensor_status,
       l.latitude,
       l.longitude,
       l.address,
       l.area_name,
       lr.reading_id AS last_reading_id,
       lr.data_type AS last_data_type,
       lr.value AS last_value,
       lr.unit AS last_unit,
       lr.received_at AS last_received_at
     FROM iot_sensors s
     JOIN location_data l ON l.location_id = s.location_id
     LEFT JOIN incoming_sensor_data lr ON lr.reading_id = (
       SELECT d.reading_id
       FROM incoming_sensor_data d
       WHERE d.sensor_id = s.sensor_id
       ORDER BY d.received_at DESC, d.reading_id DESC
       LIMIT 1
     )
     ORDER BY s.sensor_id ASC`
  );

  return rows.map(mapRawSensor);
}

export async function registerSensor(
  db: AppDatabase,
  actor: PublicUserAccount,
  input: {
    sensor_id: unknown;
    sensor_type: unknown;
    source_type: unknown;
    sensor_status?: unknown;
    latitude: unknown;
    longitude: unknown;
    address: unknown;
    area_name: unknown;
  }
): Promise<IoTSensorDto> {
  if (!IOT_WRITE_ROLES.includes(actor.role)) {
    throw new IoTServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Only IoT/Data Team or Administrator may register IoT sensors.'
    );
  }

  const latNum =
    typeof input.latitude === 'number'
      ? input.latitude
      : typeof input.latitude === 'string' && input.latitude.trim() !== ''
        ? Number(input.latitude)
        : Number.NaN;
  const lngNum =
    typeof input.longitude === 'number'
      ? input.longitude
      : typeof input.longitude === 'string' && input.longitude.trim() !== ''
        ? Number(input.longitude)
        : Number.NaN;

  const statusVal =
    typeof input.sensor_status === 'string' && input.sensor_status.trim() !== ''
      ? input.sensor_status.trim()
      : 'online';

  const check = validateSensorRegistrationPayload({
    sensor_id: input.sensor_id,
    sensor_type: input.sensor_type,
    source_type: input.source_type,
    sensor_status: statusVal,
    latitude: latNum,
    longitude: lngNum,
    address: input.address,
    area_name: input.area_name,
  });

  if (!check.valid) {
    throw new IoTServiceError(400, 'VALIDATION_ERROR', 'Sensor registration validation failed.', check.issues);
  }

  const sensorId = String(input.sensor_id).trim();
  const sensorType = String(input.sensor_type).trim() as SensorTypeValue;
  const sourceType = String(input.source_type).trim() as SensorSourceTypeValue;
  const sensorStatus = statusVal as SensorStatusValue;
  const address = String(input.address).trim();
  const areaName = String(input.area_name).trim();
  const locationId = `loc_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;

  await db.transaction(async (tx) => {
    const existing = await tx.get<{ ok: number }>(
      `SELECT 1 AS ok FROM iot_sensors WHERE upper(sensor_id) = upper(?)`,
      sensorId
    );
    if (existing) {
      throw new IoTServiceError(
        409,
        'DUPLICATE_SENSOR_ID',
        'A sensor with this Sensor ID is already registered.'
      );
    }

    await tx.run(
      `INSERT INTO location_data (location_id, latitude, longitude, address, area_name)
       VALUES (?, ?, ?, ?, ?)`,
      locationId,
      latNum,
      lngNum,
      address,
      areaName
    );

    await tx.run(
      `INSERT INTO iot_sensors (sensor_id, location_id, sensor_type, source_type, sensor_status)
       VALUES (?, ?, ?, ?, ?)`,
      sensorId,
      locationId,
      sensorType,
      sourceType,
      sensorStatus
    );
  });

  await appendGovernanceAuditLog(db, {
    actor_id: actor.user_id,
    actor_name: actor.full_name,
    actor_role: actor.role,
    action_type: 'SENSOR_REGISTERED',
    target_entity_type: 'iot_sensor',
    target_entity_id: sensorId,
    summary: `Registered IoT sensor ${sensorId} (${sensorType}, ${sourceType}, status=${sensorStatus}) at ${areaName}`,
  });

  return {
    sensor_id: sensorId,
    location_id: locationId,
    sensor_type: sensorType,
    source_type: sourceType,
    sensor_status: sensorStatus,
    is_simulated: sourceType === 'simulated_iot',
    telemetry_origin: getTelemetryOrigin(sourceType),
    location: {
      latitude: latNum,
      longitude: lngNum,
      address,
      area_name: areaName,
    },
    last_reading: null,
  };
}

export async function updateSensorStatus(
  db: AppDatabase,
  actor: PublicUserAccount,
  sensorIdRaw: string,
  sensorStatusRaw: unknown
): Promise<IoTSensorDto> {
  if (!IOT_WRITE_ROLES.includes(actor.role)) {
    throw new IoTServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Only IoT/Data Team or Administrator may update sensor status.'
    );
  }

  const sensorId = sensorIdRaw.trim();
  const nextStatus = typeof sensorStatusRaw === 'string' ? sensorStatusRaw.trim() : '';
  if (!ALL_SENSOR_STATUSES.includes(nextStatus as SensorStatusValue)) {
    throw new IoTServiceError(400, 'INVALID_SENSOR_STATUS', 'Invalid sensor_status value.');
  }

  const existing = await db.get<{ sensor_id: string; sensor_status: SensorStatusValue }>(
    `SELECT sensor_id, sensor_status FROM iot_sensors WHERE sensor_id = ?`,
    sensorId
  );
  if (!existing) {
    throw new IoTServiceError(404, 'UNKNOWN_SENSOR', 'Registered sensor not found.');
  }

  await db.run(`UPDATE iot_sensors SET sensor_status = ? WHERE sensor_id = ?`, nextStatus, sensorId);

  if (existing.sensor_status !== nextStatus) {
    await appendGovernanceAuditLog(db, {
      actor_id: actor.user_id,
      actor_name: actor.full_name,
      actor_role: actor.role,
      action_type: 'SENSOR_STATUS_UPDATED',
      target_entity_type: 'iot_sensor',
      target_entity_id: sensorId,
      summary: `Sensor ${sensorId} status updated: ${existing.sensor_status} -> ${nextStatus}`,
    });
  }

  const all = await listSensors(db, actor);
  const updated = all.find((s) => s.sensor_id === sensorId);
  if (!updated) {
    throw new IoTServiceError(404, 'UNKNOWN_SENSOR', 'Registered sensor not found.');
  }
  return updated;
}

const DEMO_SIMULATED_SENSORS: Array<{
  sensor_id: string;
  sensor_type: SensorTypeValue;
  latitude: number;
  longitude: number;
  address: string;
  area_name: string;
}> = [
  {
    sensor_id: 'SIM-DHK-WL-01',
    sensor_type: 'water_depth',
    latitude: 23.8069,
    longitude: 90.3687,
    address: 'Begum Rokeya Sarani Drainage Node (Simulated Prototype)',
    area_name: 'Mirpur-10, Dhaka',
  },
  {
    sensor_id: 'SIM-DHK-VIB-02',
    sensor_type: 'road_vibration',
    latitude: 23.7461,
    longitude: 90.3742,
    address: 'Satmasjid Road Surface Node (Simulated Prototype)',
    area_name: 'Dhanmondi, Dhaka',
  },
  {
    sensor_id: 'SIM-DHK-TRF-03',
    sensor_type: 'traffic_density',
    latitude: 23.733,
    longitude: 90.4172,
    address: 'Shapla Chattar Junction Node (Simulated Prototype)',
    area_name: 'Motijheel, Dhaka',
  },
];

export async function seedSimulatedSensors(
  db: AppDatabase,
  actor: PublicUserAccount
): Promise<{ createdCount: number; sensors: IoTSensorDto[] }> {
  if (!IOT_WRITE_ROLES.includes(actor.role)) {
    throw new IoTServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Only IoT/Data Team or Administrator may initialize simulated sensors.'
    );
  }

  const createdCount = await db.transaction(async (tx) => {
    let count = 0;
    for (const spec of DEMO_SIMULATED_SENSORS) {
      const exists = await tx.get<{ ok: number }>(
        `SELECT 1 AS ok FROM iot_sensors WHERE sensor_id = ?`,
        spec.sensor_id
      );
      if (exists) continue;

      const locationId = `loc_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      await tx.run(
        `INSERT INTO location_data (location_id, latitude, longitude, address, area_name)
         VALUES (?, ?, ?, ?, ?)`,
        locationId,
        spec.latitude,
        spec.longitude,
        spec.address,
        spec.area_name
      );

      await tx.run(
        `INSERT INTO iot_sensors (sensor_id, location_id, sensor_type, source_type, sensor_status)
         VALUES (?, ?, ?, 'simulated_iot', 'online')`,
        spec.sensor_id,
        locationId,
        spec.sensor_type
      );

      count += 1;
    }
    return count;
  });

  if (createdCount > 0) {
    await appendGovernanceAuditLog(db, {
      actor_id: actor.user_id,
      actor_name: actor.full_name,
      actor_role: actor.role,
      action_type: 'SIMULATED_SENSORS_SEEDED',
      target_entity_type: 'iot_sensor',
      target_entity_id: DEMO_SIMULATED_SENSORS.map((s) => s.sensor_id).join(','),
      summary: `Initialized ${createdCount} clearly labeled simulated prototype sensors`,
    });
  }

  return {
    createdCount,
    sensors: await listSensors(db, actor),
  };
}

export async function ingestSensorReading(
  db: AppDatabase,
  actor: PublicUserAccount,
  input: {
    sensor_id: unknown;
    report_id?: unknown;
    reading_id?: unknown;
    source_type?: unknown;
    data_type: unknown;
    value: unknown;
    unit: unknown;
    received_at?: unknown;
    allow_duplicate?: boolean;
  }
): Promise<SensorReadingDto> {
  if (!IOT_WRITE_ROLES.includes(actor.role)) {
    throw new IoTServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Only IoT/Data Team or Administrator may ingest telemetry readings.'
    );
  }

  const numericValue =
    typeof input.value === 'number'
      ? input.value
      : typeof input.value === 'string' && input.value.trim() !== ''
        ? Number(input.value)
        : Number.NaN;

  const check = validateSensorReadingPayload({
    sensor_id: input.sensor_id,
    report_id: input.report_id,
    reading_id: input.reading_id,
    data_type: input.data_type,
    value: numericValue,
    unit: input.unit,
    received_at: input.received_at,
  });

  if (!check.valid) {
    throw new IoTServiceError(400, 'VALIDATION_ERROR', 'Sensor payload validation failed.', check.issues);
  }

  const sensorId = String(input.sensor_id).trim();
  const dataType = String(input.data_type).trim();
  const unit = String(input.unit).trim();
  const reportId =
    typeof input.report_id === 'string' && input.report_id.trim() !== ''
      ? input.report_id.trim()
      : null;
  const customReadingId =
    typeof input.reading_id === 'string' && input.reading_id.trim() !== ''
      ? input.reading_id.trim()
      : null;
  const receivedAt =
    typeof input.received_at === 'string' && input.received_at.trim() !== ''
      ? new Date(input.received_at.trim()).toISOString()
      : new Date().toISOString();

  const sensor = await db.get<{
    sensor_id: string;
    sensor_type: SensorTypeValue;
    source_type: SensorSourceTypeValue;
    sensor_status: SensorStatusValue;
    area_name: string;
  }>(
    `SELECT s.sensor_id, s.sensor_type, s.source_type, s.sensor_status, l.area_name
     FROM iot_sensors s
     JOIN location_data l ON l.location_id = s.location_id
     WHERE s.sensor_id = ?`,
    sensorId
  );

  if (!sensor) {
    throw new IoTServiceError(
      404,
      'UNKNOWN_SENSOR',
      `Sensor "${sensorId}" is not registered in iot_sensors.`
    );
  }

  if (sensor.sensor_status === 'offline') {
    throw new IoTServiceError(
      409,
      'SENSOR_OFFLINE',
      `Sensor "${sensorId}" is offline and cannot accept readings.`
    );
  }

  if (input.source_type !== undefined && input.source_type !== null && input.source_type !== '') {
    const claimedSource = String(input.source_type).trim();
    if (!ALL_SENSOR_SOURCE_TYPES.includes(claimedSource as SensorSourceTypeValue)) {
      throw new IoTServiceError(400, 'INVALID_SOURCE_TYPE', 'Invalid source_type.');
    }
    if (claimedSource !== sensor.source_type) {
      throw new IoTServiceError(
        400,
        'SOURCE_TYPE_MISMATCH',
        `Payload source_type "${claimedSource}" does not match registered sensor source_type "${sensor.source_type}".`
      );
    }
  }

  const rangeError = validateDomainRangeForSensorType(sensor.sensor_type, numericValue);
  if (rangeError) {
    throw new IoTServiceError(400, 'INVALID_SENSOR_VALUE', rangeError);
  }

  let linkedReportInfo: { report_id: string; title: string; area_name: string } | null = null;
  if (reportId) {
    const rep = await db.get<{ report_id: string; title: string; area_name: string }>(
      `SELECT r.report_id, r.title, l.area_name
       FROM problem_reports r
       JOIN location_data l ON l.location_id = r.location_id
       WHERE r.report_id = ?`,
      reportId
    );
    if (!rep) {
      throw new IoTServiceError(
        400,
        'UNKNOWN_REPORT_ID',
        `Referenced report "${reportId}" was not found.`
      );
    }
    linkedReportInfo = rep;
  }

  const readingId = customReadingId ?? `rd_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;

  await db.transaction(async (tx) => {
    if (customReadingId) {
      const dupId = await tx.get<{ ok: number }>(
        `SELECT 1 AS ok FROM incoming_sensor_data WHERE reading_id = ?`,
        customReadingId
      );
      if (dupId) {
        throw new IoTServiceError(
          409,
          'DUPLICATE_READING',
          `Reading ID "${customReadingId}" has already been ingested.`
        );
      }
    }

    if (!input.allow_duplicate) {
      const dupRecent = await tx.get<{ reading_id: string; received_at: string }>(
        `SELECT reading_id, received_at
         FROM incoming_sensor_data
         WHERE sensor_id = ? AND data_type = ? AND value = ? AND unit = ?
         ORDER BY received_at DESC, reading_id DESC
         LIMIT 1`,
        sensorId,
        dataType,
        numericValue,
        unit
      );

      if (dupRecent) {
        const deltaMs = Math.abs(Date.parse(receivedAt) - Date.parse(dupRecent.received_at));
        if (dupRecent.received_at === receivedAt || deltaMs <= 3000) {
          throw new IoTServiceError(
            409,
            'DUPLICATE_READING',
            'Duplicate sensor reading submission rejected safely.'
          );
        }
      }
    }

    await tx.run(
      `INSERT INTO incoming_sensor_data (
         reading_id, sensor_id, report_id, data_type, value, unit, received_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      readingId,
      sensorId,
      reportId,
      dataType,
      numericValue,
      unit,
      receivedAt
    );

    if (linkedReportInfo) {
      const level = classifyHazardSensorLevel(sensor.sensor_type, numericValue);
      if (level !== 'normal') {
        await dispatchAlertsForReport(tx, {
          reportId: linkedReportInfo.report_id,
          areaName: linkedReportInfo.area_name,
          title: linkedReportInfo.title,
          alertTypes: [
            sensor.sensor_type === 'water_depth' ? 'waterlogging_warning' : 'hazard_zone',
          ],
          severityLevel: thresholdLevelToSeverity(level),
          isSimulated: sensor.source_type === 'simulated_iot',
          sensorId,
          sensorMetric: `${numericValue} ${unit}`,
        });
      }
    }
  });

  return {
    reading_id: readingId,
    sensor_id: sensorId,
    report_id: reportId,
    data_type: dataType,
    value: numericValue,
    unit,
    received_at: receivedAt,
    sensor_type: sensor.sensor_type,
    source_type: sensor.source_type,
    is_simulated: sensor.source_type === 'simulated_iot',
    telemetry_origin: getTelemetryOrigin(sensor.source_type),
    area_name: sensor.area_name,
  };
}

function buildSimulatedMeasurement(sensorType: SensorTypeValue): {
  data_type: string;
  value: number;
  unit: string;
} {
  const rand = crypto.randomInt(0, 1000) / 1000;
  switch (sensorType) {
    case 'water_depth':
      return {
        data_type: 'water_depth_cm',
        value: Number((12 + rand * 28).toFixed(1)),
        unit: 'cm',
      };
    case 'road_vibration':
      return {
        data_type: 'vibration_rms',
        value: Number((3.5 + rand * 11.5).toFixed(2)),
        unit: 'mm/s',
      };
    case 'traffic_density':
      return {
        data_type: 'traffic_flow',
        value: Math.round(28 + rand * 62),
        unit: 'veh/min',
      };
    case 'visibility':
      return {
        data_type: 'visibility_range',
        value: Math.round(90 + rand * 360),
        unit: 'm',
      };
  }
}

export async function generateSimulatedTelemetry(
  db: AppDatabase,
  actor: PublicUserAccount,
  options?: { sensor_id?: unknown; report_id?: unknown }
): Promise<SensorReadingDto[]> {
  if (!IOT_WRITE_ROLES.includes(actor.role)) {
    throw new IoTServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Only IoT/Data Team or Administrator may generate simulated telemetry.'
    );
  }

  const targetSensorId =
    typeof options?.sensor_id === 'string' && options.sensor_id.trim() !== ''
      ? options.sensor_id.trim()
      : null;

  const targetReportId =
    typeof options?.report_id === 'string' && options.report_id.trim() !== ''
      ? options.report_id.trim()
      : null;

  let linkedReportInfo: { report_id: string; title: string; area_name: string } | null = null;
  if (targetReportId) {
    const rep = await db.get<{ report_id: string; title: string; area_name: string }>(
      `SELECT r.report_id, r.title, l.area_name
       FROM problem_reports r
       JOIN location_data l ON l.location_id = r.location_id
       WHERE r.report_id = ?`,
      targetReportId
    );
    if (!rep) {
      throw new IoTServiceError(400, 'UNKNOWN_REPORT_ID', 'Referenced report not found.');
    }
    linkedReportInfo = rep;
  }

  type SimSensorRow = {
    sensor_id: string;
    sensor_type: SensorTypeValue;
    source_type: SensorSourceTypeValue;
    sensor_status: SensorStatusValue;
    area_name: string;
  };
  let sensors: SimSensorRow[] = [];

  if (targetSensorId) {
    const single = await db.get<SimSensorRow>(
      `SELECT s.sensor_id, s.sensor_type, s.source_type, s.sensor_status, l.area_name
       FROM iot_sensors s
       JOIN location_data l ON l.location_id = s.location_id
       WHERE s.sensor_id = ?`,
      targetSensorId
    );

    if (!single) {
      throw new IoTServiceError(404, 'UNKNOWN_SENSOR', 'Selected sensor does not exist.');
    }
    if (single.source_type !== 'simulated_iot') {
      throw new IoTServiceError(
        400,
        'CANNOT_SIMULATE_NON_SIMULATED_SENSOR',
        'Simulated telemetry can only be generated for sensors registered with source_type "simulated_iot".'
      );
    }
    if (single.sensor_status === 'offline') {
      throw new IoTServiceError(409, 'SENSOR_OFFLINE', 'Selected simulated sensor is offline.');
    }
    sensors = [single];
  } else {
    sensors = await db.all<SimSensorRow>(
      `SELECT s.sensor_id, s.sensor_type, s.source_type, s.sensor_status, l.area_name
       FROM iot_sensors s
       JOIN location_data l ON l.location_id = s.location_id
       WHERE s.source_type = 'simulated_iot' AND s.sensor_status != 'offline'
       ORDER BY s.sensor_id ASC`
    );

    if (sensors.length === 0) {
      throw new IoTServiceError(
        400,
        'NO_SIMULATED_SENSORS',
        'No active simulated_iot sensors registered. Register or initialize simulated sensors first.'
      );
    }
  }

  const generated: SensorReadingDto[] = [];
  const baseMs = Date.now();

  await db.transaction(async (tx) => {
    for (let index = 0; index < sensors.length; index += 1) {
      const sensor = sensors[index];
      const sample = buildSimulatedMeasurement(sensor.sensor_type);
      const readingId = `sim_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      const receivedAt = new Date(baseMs + index).toISOString();

      await tx.run(
        `INSERT INTO incoming_sensor_data (
           reading_id, sensor_id, report_id, data_type, value, unit, received_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        readingId,
        sensor.sensor_id,
        targetReportId,
        sample.data_type,
        sample.value,
        sample.unit,
        receivedAt
      );

      if (linkedReportInfo) {
        const level = classifyHazardSensorLevel(sensor.sensor_type, sample.value);
        if (level !== 'normal') {
          await dispatchAlertsForReport(tx, {
            reportId: linkedReportInfo.report_id,
            areaName: linkedReportInfo.area_name,
            title: linkedReportInfo.title,
            alertTypes: [
              sensor.sensor_type === 'water_depth' ? 'waterlogging_warning' : 'hazard_zone',
            ],
            severityLevel: thresholdLevelToSeverity(level),
            isSimulated: true,
            sensorId: sensor.sensor_id,
            sensorMetric: `${sample.value} ${sample.unit}`,
          });
        }
      }

      generated.push({
        reading_id: readingId,
        sensor_id: sensor.sensor_id,
        report_id: targetReportId,
        data_type: sample.data_type,
        value: sample.value,
        unit: sample.unit,
        received_at: receivedAt,
        sensor_type: sensor.sensor_type,
        source_type: 'simulated_iot',
        is_simulated: true,
        telemetry_origin: 'SIMULATED',
        area_name: sensor.area_name,
      });
    }
  });

  return generated;
}

export async function listSensorReadings(
  db: AppDatabase,
  actor: PublicUserAccount,
  options?: { sensor_id?: string; limit?: number }
): Promise<SensorReadingDto[]> {
  if (!IOT_READ_ROLES.includes(actor.role)) {
    throw new IoTServiceError(403, 'FORBIDDEN_ROLE', 'Not authorized to view sensor readings.');
  }

  const limitRaw = options?.limit ?? 50;
  const limit = Math.min(200, Math.max(1, Number.isFinite(limitRaw) ? limitRaw : 50));
  const sensorFilter = options?.sensor_id?.trim() ?? '';

  type RawReadingRow = {
    reading_id: string;
    sensor_id: string;
    report_id: string | null;
    data_type: string;
    value: number;
    unit: string;
    received_at: string;
    sensor_type: SensorTypeValue;
    source_type: SensorSourceTypeValue;
    area_name: string;
  };

  const rows = sensorFilter
    ? await db.all<RawReadingRow>(
        `SELECT
           d.reading_id, d.sensor_id, d.report_id, d.data_type, d.value, d.unit, d.received_at,
           s.sensor_type, s.source_type, l.area_name
         FROM incoming_sensor_data d
         JOIN iot_sensors s ON s.sensor_id = d.sensor_id
         JOIN location_data l ON l.location_id = s.location_id
         WHERE d.sensor_id = ?
         ORDER BY d.received_at DESC, d.reading_id DESC
         LIMIT ?`,
        sensorFilter,
        limit
      )
    : await db.all<RawReadingRow>(
        `SELECT
           d.reading_id, d.sensor_id, d.report_id, d.data_type, d.value, d.unit, d.received_at,
           s.sensor_type, s.source_type, l.area_name
         FROM incoming_sensor_data d
         JOIN iot_sensors s ON s.sensor_id = d.sensor_id
         JOIN location_data l ON l.location_id = s.location_id
         ORDER BY d.received_at DESC, d.reading_id DESC
         LIMIT ?`,
        limit
      );

  return rows.map((row) => ({
    reading_id: row.reading_id,
    sensor_id: row.sensor_id,
    report_id: row.report_id,
    data_type: row.data_type,
    value: Number(row.value),
    unit: row.unit,
    received_at: row.received_at,
    sensor_type: row.sensor_type,
    source_type: row.source_type,
    is_simulated: row.source_type === 'simulated_iot',
    telemetry_origin: getTelemetryOrigin(row.source_type),
    area_name: row.area_name,
  }));
}
