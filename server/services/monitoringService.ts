import type { AppDatabase } from '../db/types.ts';
import { getBilingualCategoryMeta } from '../../shared/categories.ts';
import {
  classifyHazardSensorLevel,
  classifyWaterloggingLevel,
  HAZARD_SENSOR_THRESHOLDS,
  normalizeDateFilterBound,
  WATERLOGGING_THRESHOLDS_CM,
  type MonitoringThresholdLevel,
} from '../../shared/monitoring.ts';
import type { BilingualText, PriorityLevel } from '../../src/types/domain.ts';
import {
  ALL_REPORT_STATUSES,
  ALL_SEVERITY_LEVELS,
  getPriorityLevelFromScore,
  validateCoordinates,
  type ReportStatusValue,
  type SensorSourceTypeValue,
  type SensorStatusValue,
  type SensorTypeValue,
  type SeverityLevelValue,
  type SrsRoleValue,
} from '../validation/validators.ts';
import { parseStoredDetectedProblem, type AnalysisSource } from './aiAnalysisService.ts';
import type { PublicUserAccount } from './authService.ts';
import { getTelemetryOrigin, type TelemetryOrigin } from './iotService.ts';
import { listCategories, type CategoryRecordDto } from './reportService.ts';

export const MONITORING_READ_ROLES: SrsRoleValue[] = [
  'citizen',
  'municipal_authority',
  'traffic_safety',
  'maintenance_team',
  'administrator',
];

export class MonitoringServiceError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface SmartMapReportDto {
  report_id: string;
  title: string;
  description: string;
  category_id: string;
  category_name: BilingualText;
  current_status: ReportStatusValue;
  submitted_at: string;
  location: {
    location_id: string;
    latitude: number;
    longitude: number;
    address: string;
    area_name: string;
  };
  evidence_count: number;
  latest_analysis: {
    analysis_id: string;
    severity_level: SeverityLevelValue;
    priority_score: number;
    priority_level: PriorityLevel;
    analysis_source: AnalysisSource;
    analyzed_at: string;
  } | null;
  coordinate_valid: boolean;
  coordinate_issue: 'outside_bangladesh_bounds' | 'invalid_coordinates' | null;
}

export interface AffectedAreaSummaryDto {
  area_name: string;
  total_reports: number;
  resolved_reports: number;
  open_reports: number;
  critical_high_reports: number;
  mapped_reports: number;
  unmapped_reports: number;
}

export interface SmartMapResponseDto {
  categories: CategoryRecordDto[];
  availableAreas: string[];
  affectedAreas: AffectedAreaSummaryDto[];
  mappedReports: SmartMapReportDto[];
  unmappedReports: SmartMapReportDto[];
  summary: {
    totalMatched: number;
    mappedCount: number;
    unmappedCount: number;
    bySeverity: Record<SeverityLevelValue | 'unclassified', number>;
    byStatus: Record<ReportStatusValue, number>;
  };
}

export interface MonitoringSensorDto {
  sensor_id: string;
  sensor_type: SensorTypeValue;
  source_type: SensorSourceTypeValue;
  sensor_status: SensorStatusValue;
  is_simulated: boolean;
  telemetry_origin: TelemetryOrigin;
  area_name: string;
  address: string;
  latitude: number;
  longitude: number;
  coordinate_valid: boolean;
  last_reading: {
    reading_id: string;
    report_id: string | null;
    data_type: string;
    value: number;
    unit: string;
    received_at: string;
    threshold_level: MonitoringThresholdLevel;
  } | null;
}

export interface MonitoringReadingDto {
  reading_id: string;
  sensor_id: string;
  report_id: string | null;
  sensor_type: SensorTypeValue;
  source_type: SensorSourceTypeValue;
  is_simulated: boolean;
  telemetry_origin: TelemetryOrigin;
  area_name: string;
  data_type: string;
  value: number;
  unit: string;
  received_at: string;
  threshold_level: MonitoringThresholdLevel;
}

export interface WaterloggingMonitorResponseDto {
  reports: SmartMapReportDto[];
  sensors: MonitoringSensorDto[];
  readings: MonitoringReadingDto[];
  thresholds: {
    elevated_cm: number;
    critical_cm: number;
  };
  summary: {
    totalReports: number;
    activeSensors: number;
    criticalSensors: number;
    elevatedSensors: number;
    simulatedSensorCount: number;
  };
}

export interface HazardReportDto extends SmartMapReportDto {
  hazard_origin_label: 'reported_hazard_category' | 'inferred_high_severity_ai';
  is_inferred: boolean;
}

export interface HazardMonitorResponseDto {
  categories: CategoryRecordDto[];
  reports: HazardReportDto[];
  sensors: MonitoringSensorDto[];
  readings: MonitoringReadingDto[];
  thresholds: typeof HAZARD_SENSOR_THRESHOLDS;
  summary: {
    totalReports: number;
    criticalOrHighCount: number;
    elevatedSensorCount: number;
    simulatedSensorCount: number;
  };
}

function escapeSqlLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, '\\$&');
}

interface RawMapReportRow {
  report_id: string;
  title: string;
  description: string;
  category_id: string;
  category_name: string;
  category_description: string;
  current_status: ReportStatusValue;
  submitted_at: string;
  location_id: string;
  latitude: number;
  longitude: number;
  address: string;
  area_name: string;
  evidence_count: number;
  analysis_id: string | null;
  severity_level: SeverityLevelValue | null;
  priority_score: number | null;
  detected_problem: string | null;
  analyzed_at: string | null;
}

function mapRawSmartMapReport(row: RawMapReportRow): SmartMapReportDto {
  const catMeta = getBilingualCategoryMeta(row.category_id);
  const parsedAi = row.detected_problem ? parseStoredDetectedProblem(row.detected_problem) : null;
  const latitude = Number(row.latitude);
  const longitude = Number(row.longitude);
  const priorityScore = row.priority_score !== null ? Number(row.priority_score) : null;
  const coordCheck = validateCoordinates(latitude, longitude, {
    requireBangladeshBounds: true,
  });

  return {
    report_id: row.report_id,
    title: row.title,
    description: row.description,
    category_id: row.category_id,
    category_name: catMeta?.category_name ?? { bn: row.category_name, en: row.category_name },
    current_status: row.current_status,
    submitted_at: row.submitted_at,
    location: {
      location_id: row.location_id,
      latitude,
      longitude,
      address: row.address,
      area_name: row.area_name,
    },
    evidence_count: Number(row.evidence_count ?? 0),
    latest_analysis:
      row.analysis_id && row.severity_level && priorityScore !== null && row.analyzed_at
        ? {
            analysis_id: row.analysis_id,
            severity_level: row.severity_level,
            priority_score: priorityScore,
            priority_level: getPriorityLevelFromScore(priorityScore),
            analysis_source: parsedAi?.analysis_source ?? 'rule_based_fallback',
            analyzed_at: row.analyzed_at,
          }
        : null,
    coordinate_valid: coordCheck.valid,
    coordinate_issue: coordCheck.valid
      ? null
      : coordCheck.reason === 'nan'
        ? 'invalid_coordinates'
        : 'outside_bangladesh_bounds',
  };
}

async function queryFilteredReports(
  db: AppDatabase,
  filters?: {
    category_id?: string;
    severity?: string;
    status?: string;
    area?: string;
    date_from?: string;
    date_to?: string;
    q?: string;
  }
): Promise<SmartMapReportDto[]> {
  const conditions: string[] = [];
  const params: Array<string> = [];

  const categoryId = filters?.category_id?.trim() ?? '';
  if (categoryId && categoryId !== 'all') {
    conditions.push('r.category_id = ?');
    params.push(categoryId);
  }

  const status = filters?.status?.trim() ?? '';
  if (status && status !== 'all' && ALL_REPORT_STATUSES.includes(status as ReportStatusValue)) {
    conditions.push('r.current_status = ?');
    params.push(status);
  }

  const area = filters?.area?.trim() ?? '';
  if (area && area !== 'all') {
    const likeArea = `%${escapeSqlLikePattern(area)}%`;
    conditions.push("lower(l.area_name) LIKE lower(?) ESCAPE '\\'");
    params.push(likeArea);
  }

  const severity = filters?.severity?.trim() ?? '';
  if (severity && severity !== 'all') {
    if (severity === 'unclassified') {
      conditions.push('a.analysis_id IS NULL');
    } else if (ALL_SEVERITY_LEVELS.includes(severity as SeverityLevelValue)) {
      conditions.push('a.severity_level = ?');
      params.push(severity);
    }
  }

  const startIso = normalizeDateFilterBound(filters?.date_from, 'start');
  if (startIso) {
    conditions.push('r.submitted_at >= ?');
    params.push(startIso);
  }

  const endIso = normalizeDateFilterBound(filters?.date_to, 'end');
  if (endIso) {
    conditions.push('r.submitted_at <= ?');
    params.push(endIso);
  }

  const query = filters?.q?.trim() ?? '';
  if (query.length > 0) {
    const likeTerm = `%${escapeSqlLikePattern(query)}%`;
    conditions.push(
      "(upper(r.report_id) LIKE upper(?) ESCAPE '\\' OR lower(r.title) LIKE lower(?) ESCAPE '\\' OR lower(l.area_name) LIKE lower(?) ESCAPE '\\' OR lower(l.address) LIKE lower(?) ESCAPE '\\')"
    );
    params.push(likeTerm, likeTerm, likeTerm, likeTerm);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const rows = await db.all<RawMapReportRow>(
    `SELECT
       r.report_id, r.title, r.description, r.category_id, r.current_status, r.submitted_at,
       l.location_id, l.latitude, l.longitude, l.address, l.area_name,
       c.category_name, c.description AS category_description,
       (SELECT COUNT(*) FROM supporting_evidence se WHERE se.report_id = r.report_id) AS evidence_count,
       a.analysis_id, a.severity_level, a.priority_score, a.detected_problem, a.analyzed_at
     FROM problem_reports r
     JOIN location_data l ON l.location_id = r.location_id
     JOIN categories c ON c.category_id = r.category_id
     LEFT JOIN ai_analysis_records a ON a.analysis_id = (
       SELECT a2.analysis_id
       FROM ai_analysis_records a2
       WHERE a2.report_id = r.report_id
       ORDER BY a2.analyzed_at DESC, a2.analysis_id DESC
       LIMIT 1
     )
     ${whereClause}
     ORDER BY r.submitted_at DESC`,
    ...params
  );

  return rows.map(mapRawSmartMapReport);
}

// Public-safe Smart Map read (FR20 & FR21) — explicitly excludes reporter PII (user_id, email, phone, full_name)
export async function getSmartMapData(
  db: AppDatabase,
  filters?: {
    category_id?: string;
    severity?: string;
    status?: string;
    area?: string;
    date_from?: string;
    date_to?: string;
    q?: string;
  }
): Promise<SmartMapResponseDto> {
  const reports = await queryFilteredReports(db, filters);
  const mappedReports: SmartMapReportDto[] = [];
  const unmappedReports: SmartMapReportDto[] = [];
  const areaBuckets = new Map<string, AffectedAreaSummaryDto>();

  const bySeverity: Record<SeverityLevelValue | 'unclassified', number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    unclassified: 0,
  };

  const byStatus: Record<ReportStatusValue, number> = {
    submitted: 0,
    validated: 0,
    under_review: 0,
    assigned: 0,
    in_progress: 0,
    resolved: 0,
    rejected: 0,
  };

  for (const report of reports) {
    if (report.coordinate_valid) {
      mappedReports.push(report);
    } else {
      unmappedReports.push(report);
    }

    const sevKey = report.latest_analysis?.severity_level ?? 'unclassified';
    bySeverity[sevKey] += 1;
    byStatus[report.current_status] += 1;

    const areaKey = report.location.area_name?.trim() || 'Unspecified';
    const existingArea = areaBuckets.get(areaKey) ?? {
      area_name: areaKey,
      total_reports: 0,
      resolved_reports: 0,
      open_reports: 0,
      critical_high_reports: 0,
      mapped_reports: 0,
      unmapped_reports: 0,
    };
    existingArea.total_reports += 1;
    if (report.current_status === 'resolved') {
      existingArea.resolved_reports += 1;
    } else if (report.current_status !== 'rejected') {
      existingArea.open_reports += 1;
    }
    if (
      report.latest_analysis?.severity_level === 'critical' ||
      report.latest_analysis?.severity_level === 'high'
    ) {
      existingArea.critical_high_reports += 1;
    }
    if (report.coordinate_valid) {
      existingArea.mapped_reports += 1;
    } else {
      existingArea.unmapped_reports += 1;
    }
    areaBuckets.set(areaKey, existingArea);
  }

  const availableAreaRows = await db.all<{ area_name: string }>(
    `SELECT DISTINCT l.area_name
     FROM problem_reports r
     JOIN location_data l ON l.location_id = r.location_id
     ORDER BY l.area_name ASC`
  );

  const affectedAreas = Array.from(areaBuckets.values()).sort(
    (a, b) => b.total_reports - a.total_reports || a.area_name.localeCompare(b.area_name)
  );

  return {
    categories: await listCategories(db),
    availableAreas: availableAreaRows.map((row) => row.area_name),
    affectedAreas,
    mappedReports,
    unmappedReports,
    summary: {
      totalMatched: reports.length,
      mappedCount: mappedReports.length,
      unmappedCount: unmappedReports.length,
      bySeverity,
      byStatus,
    },
  };
}

interface RawMonitoringSensorRow {
  sensor_id: string;
  sensor_type: SensorTypeValue;
  source_type: SensorSourceTypeValue;
  sensor_status: SensorStatusValue;
  area_name: string;
  address: string;
  latitude: number;
  longitude: number;
  last_reading_id: string | null;
  last_report_id: string | null;
  last_data_type: string | null;
  last_value: number | null;
  last_unit: string | null;
  last_received_at: string | null;
}

async function querySensorsByTypes(
  db: AppDatabase,
  sensorTypes: SensorTypeValue[]
): Promise<MonitoringSensorDto[]> {
  const placeholders = sensorTypes.map(() => '?').join(', ');
  const rows = await db.all<RawMonitoringSensorRow>(
    `SELECT
       s.sensor_id, s.sensor_type, s.source_type, s.sensor_status,
       l.area_name, l.address, l.latitude, l.longitude,
       lr.reading_id AS last_reading_id,
       lr.report_id AS last_report_id,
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
     WHERE s.sensor_type IN (${placeholders})
     ORDER BY s.sensor_id ASC`,
    ...sensorTypes
  );

  return rows.map((row) => {
    const latitude = Number(row.latitude);
    const longitude = Number(row.longitude);
    const lastValue = row.last_value !== null ? Number(row.last_value) : null;
    const coordCheck = validateCoordinates(latitude, longitude, {
      requireBangladeshBounds: true,
    });
    return {
      sensor_id: row.sensor_id,
      sensor_type: row.sensor_type,
      source_type: row.source_type,
      sensor_status: row.sensor_status,
      is_simulated: row.source_type === 'simulated_iot',
      telemetry_origin: getTelemetryOrigin(row.source_type),
      area_name: row.area_name,
      address: row.address,
      latitude,
      longitude,
      coordinate_valid: coordCheck.valid,
      last_reading:
        row.last_reading_id &&
        row.last_data_type &&
        lastValue !== null &&
        row.last_unit &&
        row.last_received_at
          ? {
              reading_id: row.last_reading_id,
              report_id: row.last_report_id,
              data_type: row.last_data_type,
              value: lastValue,
              unit: row.last_unit,
              received_at: row.last_received_at,
              threshold_level: classifyHazardSensorLevel(row.sensor_type, lastValue),
            }
          : null,
    };
  });
}

async function queryReadingsBySensorTypes(
  db: AppDatabase,
  sensorTypes: SensorTypeValue[],
  limit = 30
): Promise<MonitoringReadingDto[]> {
  const placeholders = sensorTypes.map(() => '?').join(', ');
  const rows = await db.all<{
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
  }>(
    `SELECT
       d.reading_id, d.sensor_id, d.report_id, d.data_type, d.value, d.unit, d.received_at,
       s.sensor_type, s.source_type, l.area_name
     FROM incoming_sensor_data d
     JOIN iot_sensors s ON s.sensor_id = d.sensor_id
     JOIN location_data l ON l.location_id = s.location_id
     WHERE s.sensor_type IN (${placeholders})
     ORDER BY d.received_at DESC, d.reading_id DESC
     LIMIT ?`,
    ...sensorTypes,
    limit
  );

  return rows.map((row) => {
    const val = Number(row.value);
    return {
      reading_id: row.reading_id,
      sensor_id: row.sensor_id,
      report_id: row.report_id,
      sensor_type: row.sensor_type,
      source_type: row.source_type,
      is_simulated: row.source_type === 'simulated_iot',
      telemetry_origin: getTelemetryOrigin(row.source_type),
      area_name: row.area_name,
      data_type: row.data_type,
      value: val,
      unit: row.unit,
      received_at: row.received_at,
      threshold_level: classifyHazardSensorLevel(row.sensor_type, val),
    };
  });
}

export async function getWaterloggingMonitorData(
  db: AppDatabase,
  actor: PublicUserAccount,
  filters?: { severity?: string; status?: string; q?: string }
): Promise<WaterloggingMonitorResponseDto> {
  if (!MONITORING_READ_ROLES.includes(actor.role)) {
    throw new MonitoringServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Your role is not authorized to access waterlogging monitoring.'
    );
  }

  const [reports, sensors, readings] = await Promise.all([
    queryFilteredReports(db, {
      category_id: 'cat_waterlogging',
      severity: filters?.severity,
      status: filters?.status,
      q: filters?.q,
    }),
    querySensorsByTypes(db, ['water_depth']),
    queryReadingsBySensorTypes(db, ['water_depth'], 30),
  ]);

  let criticalSensors = 0;
  let elevatedSensors = 0;
  let simulatedSensorCount = 0;

  for (const sensor of sensors) {
    if (sensor.is_simulated) simulatedSensorCount += 1;
    if (sensor.last_reading) {
      const level = classifyWaterloggingLevel(sensor.last_reading.value);
      if (level === 'critical') criticalSensors += 1;
      else if (level === 'elevated') elevatedSensors += 1;
    }
  }

  return {
    reports,
    sensors,
    readings,
    thresholds: {
      elevated_cm: WATERLOGGING_THRESHOLDS_CM.elevated,
      critical_cm: WATERLOGGING_THRESHOLDS_CM.critical,
    },
    summary: {
      totalReports: reports.length,
      activeSensors: sensors.filter((s) => s.sensor_status !== 'offline').length,
      criticalSensors,
      elevatedSensors,
      simulatedSensorCount,
    },
  };
}

export async function getHazardMonitorData(
  db: AppDatabase,
  actor: PublicUserAccount,
  filters?: { category_id?: string; severity?: string; q?: string }
): Promise<HazardMonitorResponseDto> {
  if (!MONITORING_READ_ROLES.includes(actor.role)) {
    throw new MonitoringServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Your role is not authorized to access hazard monitoring.'
    );
  }

  const requestedCategory = filters?.category_id?.trim() ?? 'all';
  const hazardSensorTypes: SensorTypeValue[] = ['road_vibration', 'traffic_density', 'visibility'];

  const [allReports, sensors, readings, categories] = await Promise.all([
    queryFilteredReports(db, {
      category_id: requestedCategory === 'all' ? undefined : requestedCategory,
      severity: filters?.severity,
      q: filters?.q,
    }),
    querySensorsByTypes(db, hazardSensorTypes),
    queryReadingsBySensorTypes(db, hazardSensorTypes, 30),
    listCategories(db),
  ]);

  // When category filter is "all", focus on hazard-relevant reports:
  // direct hazard/pothole/streetlight categories OR any high/critical AI-classified report.
  const hazardReports: HazardReportDto[] = allReports
    .filter((report) => {
      if (requestedCategory !== 'all') return true;
      return (
        report.category_id === 'cat_hazard' ||
        report.category_id === 'cat_pothole' ||
        report.category_id === 'cat_streetlight' ||
        report.latest_analysis?.severity_level === 'high' ||
        report.latest_analysis?.severity_level === 'critical'
      );
    })
    .map((report) => {
      const isDirectHazard = report.category_id === 'cat_hazard';
      return {
        ...report,
        hazard_origin_label: isDirectHazard
          ? 'reported_hazard_category'
          : 'inferred_high_severity_ai',
        is_inferred: !isDirectHazard,
      };
    });

  return {
    categories,
    reports: hazardReports,
    sensors,
    readings,
    thresholds: HAZARD_SENSOR_THRESHOLDS,
    summary: {
      totalReports: hazardReports.length,
      criticalOrHighCount: hazardReports.filter(
        (r) =>
          r.latest_analysis?.severity_level === 'critical' ||
          r.latest_analysis?.severity_level === 'high'
      ).length,
      elevatedSensorCount: sensors.filter(
        (s) => s.last_reading && s.last_reading.threshold_level !== 'normal'
      ).length,
      simulatedSensorCount: sensors.filter((s) => s.is_simulated).length,
    },
  };
}
