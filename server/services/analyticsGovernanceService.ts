import type { DatabaseSync } from 'node:sqlite';
import { getBilingualCategoryMeta } from '../../shared/categories.ts';
import {
  classifyHazardSensorLevel,
  normalizeDateFilterBound,
} from '../../shared/monitoring.ts';
import { ANALYTICS_VIEW_ROLES } from '../../shared/workflow.ts';
import type { BilingualText, PriorityLevel } from '../../src/types/domain.ts';
import {
  ALL_REPORT_STATUSES,
  ALL_SENSOR_TYPES,
  ALL_SRS_ROLES,
  getPriorityLevelFromScore,
  validateCoordinates,
  type ReportStatusValue,
  type SensorSourceTypeValue,
  type SensorStatusValue,
  type SensorTypeValue,
  type SeverityLevelValue,
  type SrsRoleValue,
} from '../validation/validators.ts';
import type { PublicUserAccount } from './authService.ts';
import { listCategories, type CategoryRecordDto } from './reportService.ts';
import {
  readGovernanceAuditEntries,
  type GovernanceAuditEntry,
} from '../security/governanceAudit.ts';

export type TrendGranularity = 'daily' | 'weekly' | 'monthly';

export type RoleChartScope =
  | 'citizen_own_analytics'
  | 'municipal_operations'
  | 'maintenance_own_performance'
  | 'traffic_hazard_analytics'
  | 'iot_telemetry_only'
  | 'admin_system_overview';

export class AnalyticsGovernanceError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface AnalyticsAreaItemDto {
  area_name: string;
  total_reports: number;
  resolved_reports: number;
  open_reports: number;
  critical_high_reports: number;
  mapped_reports: number;
  unmapped_reports: number;
}

export interface AnalyticsIotSummaryDto {
  total_sensors: number;
  online_sensors: number;
  intermittent_sensors: number;
  offline_sensors: number;
  simulated_sensors: number;
  real_sensors: number;
  total_readings: number;
  elevated_or_critical_readings: number;
  by_sensor_type: Array<{
    sensor_type: SensorTypeValue;
    total_sensors: number;
    online_sensors: number;
    reading_count: number;
    elevated_count: number;
  }>;
  trend: Array<{
    date: string;
    total_readings: number;
    elevated_readings: number;
  }>;
}

export interface AnalyticsSummaryDto {
  chart_scope?: RoleChartScope;
  filters_applied: {
    date_from: string | null;
    date_to: string | null;
    category_id: string | null;
    status: string | null;
    area: string | null;
    granularity: TrendGranularity;
  };
  categories: CategoryRecordDto[];
  available_areas: string[];
  summary: {
    total_reports: number;
    open_reports: number;
    assigned_reports: number;
    in_progress_reports: number;
    resolved_reports: number;
    rejected_reports: number;
    resolution_rate_percent: number;
    average_priority_score: number | null;
  };
  by_status: Record<ReportStatusValue, number>;
  by_category: Array<{
    category_id: string;
    category_name: BilingualText;
    count: number;
    resolved_count: number;
  }>;
  by_severity: Record<SeverityLevelValue | 'unclassified', number>;
  by_priority: Record<PriorityLevel | 'unclassified', number>;
  by_area: AnalyticsAreaItemDto[];
  nearby_public_areas?: Array<{
    area_name: string;
    total_reports: number;
    resolved_reports: number;
  }>;
  map_coverage: {
    mapped_reports: number;
    unmapped_reports: number;
  };
  waterlogging_and_hazards: {
    waterlogging_reports: number;
    hazard_reports: number;
    high_or_critical_reports: number;
    water_depth_readings_total: number;
    water_depth_elevated_or_critical: number;
    hazard_sensor_readings_total: number;
    has_simulated_telemetry: boolean;
  };
  iot_analytics: AnalyticsIotSummaryDto | null;
  maintenance_workload: Array<{
    user_id: string;
    full_name: string;
    account_status: string;
    pending_count: number;
    accepted_count: number;
    in_progress_count: number;
    completed_count: number;
    verified_resolved_count: number;
    total_assignments: number;
  }>;
  trends_over_time: Array<{
    date: string;
    submitted_count: number;
    resolved_count: number;
  }>;
}

export interface AdminAuditHistoryEntryDto {
  history_id: string;
  report_id: string;
  report_title: string;
  category_id: string;
  category_name: BilingualText;
  area_name: string;
  current_report_status: ReportStatusValue;
  changed_by: string;
  changed_by_name: string;
  changed_by_role: SrsRoleValue;
  previous_status: ReportStatusValue | null;
  new_status: ReportStatusValue;
  remarks: string;
  changed_at: string;
}

export interface AdminAuditHistoryResponseDto {
  entries: AdminAuditHistoryEntryDto[];
  governance_entries: GovernanceAuditEntry[];
  summary: {
    total_history_records: number;
    total_governance_records: number;
    total_combined_records: number;
    total_reports_tracked: number;
    active_users_count: number;
    suspended_users_count: number;
    pending_users_count: number;
  };
}

function escapeSqlLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, '\\$&');
}

export function normalizeTrendGranularity(raw?: string): TrendGranularity {
  if (raw === 'weekly' || raw === 'monthly') {
    return raw;
  }
  return 'daily';
}

export function toTrendBucketKey(isoTimestamp: string, granularity: TrendGranularity): string {
  const dayKey = isoTimestamp.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) {
    return '';
  }
  if (granularity === 'daily') {
    return dayKey;
  }
  if (granularity === 'monthly') {
    return dayKey.slice(0, 7);
  }
  // ISO week start (Monday UTC)
  const parsed = new Date(`${dayKey}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    return dayKey;
  }
  const dayOfWeek = parsed.getUTCDay(); // 0=Sun .. 6=Sat
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  parsed.setUTCDate(parsed.getUTCDate() + diffToMonday);
  return parsed.toISOString().slice(0, 10);
}

function createEmptyStatusRecord(): Record<ReportStatusValue, number> {
  return {
    submitted: 0,
    validated: 0,
    under_review: 0,
    assigned: 0,
    in_progress: 0,
    resolved: 0,
    rejected: 0,
  };
}

function buildIotAnalytics(
  db: DatabaseSync,
  startIso: string | null,
  endIso: string | null,
  granularity: TrendGranularity
): AnalyticsIotSummaryDto {
  const sensorRows = db
    .prepare(
      `SELECT sensor_id, sensor_type, source_type, sensor_status
       FROM iot_sensors`
    )
    .all() as Array<{
    sensor_id: string;
    sensor_type: SensorTypeValue;
    source_type: SensorSourceTypeValue;
    sensor_status: SensorStatusValue;
  }>;

  const readingConds: string[] = [];
  const readingParams: Array<string> = [];
  if (startIso) {
    readingConds.push('d.received_at >= ?');
    readingParams.push(startIso);
  }
  if (endIso) {
    readingConds.push('d.received_at <= ?');
    readingParams.push(endIso);
  }
  const readingWhere = readingConds.length > 0 ? `WHERE ${readingConds.join(' AND ')}` : '';

  const readingRows = db
    .prepare(
      `SELECT d.sensor_id, s.sensor_type, d.value, d.received_at
       FROM incoming_sensor_data d
       JOIN iot_sensors s ON s.sensor_id = d.sensor_id
       ${readingWhere}
       ORDER BY d.received_at ASC`
    )
    .all(...readingParams) as Array<{
    sensor_id: string;
    sensor_type: SensorTypeValue;
    value: number;
    received_at: string;
  }>;

  let onlineSensors = 0;
  let intermittentSensors = 0;
  let offlineSensors = 0;
  let simulatedSensors = 0;
  let realSensors = 0;

  const typeMap = new Map<
    SensorTypeValue,
    {
      sensor_type: SensorTypeValue;
      total_sensors: number;
      online_sensors: number;
      reading_count: number;
      elevated_count: number;
    }
  >();

  for (const st of ALL_SENSOR_TYPES) {
    typeMap.set(st, {
      sensor_type: st,
      total_sensors: 0,
      online_sensors: 0,
      reading_count: 0,
      elevated_count: 0,
    });
  }

  for (const sensor of sensorRows) {
    if (sensor.sensor_status === 'online') onlineSensors += 1;
    else if (sensor.sensor_status === 'intermittent') intermittentSensors += 1;
    else offlineSensors += 1;

    if (sensor.source_type === 'simulated_iot') simulatedSensors += 1;
    else realSensors += 1;

    const entry = typeMap.get(sensor.sensor_type);
    if (entry) {
      entry.total_sensors += 1;
      if (sensor.sensor_status === 'online') entry.online_sensors += 1;
    }
  }

  let elevatedReadings = 0;
  const trendBuckets = new Map<
    string,
    { date: string; total_readings: number; elevated_readings: number }
  >();

  for (const r of readingRows) {
    const level = classifyHazardSensorLevel(r.sensor_type, r.value);
    const isElevated = level === 'elevated' || level === 'critical';
    if (isElevated) {
      elevatedReadings += 1;
    }

    const typeEntry = typeMap.get(r.sensor_type);
    if (typeEntry) {
      typeEntry.reading_count += 1;
      if (isElevated) typeEntry.elevated_count += 1;
    }

    const bucketKey = toTrendBucketKey(r.received_at, granularity);
    if (bucketKey) {
      const tEntry = trendBuckets.get(bucketKey) ?? {
        date: bucketKey,
        total_readings: 0,
        elevated_readings: 0,
      };
      tEntry.total_readings += 1;
      if (isElevated) tEntry.elevated_readings += 1;
      trendBuckets.set(bucketKey, tEntry);
    }
  }

  return {
    total_sensors: sensorRows.length,
    online_sensors: onlineSensors,
    intermittent_sensors: intermittentSensors,
    offline_sensors: offlineSensors,
    simulated_sensors: simulatedSensors,
    real_sensors: realSensors,
    total_readings: readingRows.length,
    elevated_or_critical_readings: elevatedReadings,
    by_sensor_type: Array.from(typeMap.values()).filter(
      (item) => item.total_sensors > 0 || item.reading_count > 0
    ),
    trend: Array.from(trendBuckets.values()).sort((a, b) => a.date.localeCompare(b.date)),
  };
}

interface ScopedAnalyticsOptions {
  chartScope: RoleChartScope;
  extraReportConditions?: string[];
  extraReportParams?: Array<string>;
  includeAllMaintenanceWorkload: boolean;
  onlyMaintenanceUserId?: string;
  includeIotAnalytics: boolean;
  includeNearbyPublicAreas?: boolean;
  iotOnlyMode?: boolean;
}

function computeAnalyticsDataset(
  db: DatabaseSync,
  filters:
    | {
        date_from?: string;
        date_to?: string;
        category_id?: string;
        status?: string;
        area?: string;
        granularity?: string;
      }
    | undefined,
  options: ScopedAnalyticsOptions
): AnalyticsSummaryDto {
  const granularity = normalizeTrendGranularity(filters?.granularity);
  const startIso = normalizeDateFilterBound(filters?.date_from, 'start');
  const endIso = normalizeDateFilterBound(filters?.date_to, 'end');
  const categoryId = filters?.category_id?.trim() ?? '';
  const status = filters?.status?.trim() ?? '';
  const area = filters?.area?.trim() ?? '';

  // IoT/Data Team strict telemetry-only scope (no citizen reports or maintenance staff breakdown)
  if (options.iotOnlyMode) {
    const aiRows = db
      .prepare(
        `SELECT a.severity_level, a.priority_score
         FROM ai_analysis_records a
         JOIN (
           SELECT report_id, MAX(rowid) AS max_rowid
           FROM ai_analysis_records
           GROUP BY report_id
         ) latest ON latest.report_id = a.report_id AND latest.max_rowid = a.rowid`
      )
      .all() as Array<{ severity_level: SeverityLevelValue; priority_score: number }>;

    const bySeverity: Record<SeverityLevelValue | 'unclassified', number> = {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
      unclassified: 0,
    };
    const byPriority: Record<PriorityLevel | 'unclassified', number> = {
      p1_urgent: 0,
      p2_high: 0,
      p3_normal: 0,
      p4_low: 0,
      unclassified: 0,
    };
    let prioritySum = 0;
    for (const row of aiRows) {
      bySeverity[row.severity_level] += 1;
      byPriority[getPriorityLevelFromScore(row.priority_score)] += 1;
      prioritySum += row.priority_score;
    }

    const iotAnalytics = buildIotAnalytics(db, startIso, endIso, granularity);
    const waterSensorStats = iotAnalytics.by_sensor_type.find(
      (item) => item.sensor_type === 'water_depth'
    );
    const hazardReadingCount = iotAnalytics.by_sensor_type
      .filter((item) => item.sensor_type !== 'water_depth')
      .reduce((acc, item) => acc + item.reading_count, 0);

    return {
      chart_scope: options.chartScope,
      filters_applied: {
        date_from: filters?.date_from?.trim() || null,
        date_to: filters?.date_to?.trim() || null,
        category_id: null,
        status: null,
        area: null,
        granularity,
      },
      categories: listCategories(db),
      available_areas: [],
      summary: {
        total_reports: 0,
        open_reports: 0,
        assigned_reports: 0,
        in_progress_reports: 0,
        resolved_reports: 0,
        rejected_reports: 0,
        resolution_rate_percent: 0,
        average_priority_score: aiRows.length > 0 ? Math.round(prioritySum / aiRows.length) : null,
      },
      by_status: createEmptyStatusRecord(),
      by_category: [],
      by_severity: bySeverity,
      by_priority: byPriority,
      by_area: [],
      map_coverage: { mapped_reports: 0, unmapped_reports: 0 },
      waterlogging_and_hazards: {
        waterlogging_reports: 0,
        hazard_reports: 0,
        high_or_critical_reports: bySeverity.critical + bySeverity.high,
        water_depth_readings_total: waterSensorStats?.reading_count ?? 0,
        water_depth_elevated_or_critical: waterSensorStats?.elevated_count ?? 0,
        hazard_sensor_readings_total: hazardReadingCount,
        has_simulated_telemetry: iotAnalytics.simulated_sensors > 0,
      },
      iot_analytics: iotAnalytics,
      maintenance_workload: [],
      trends_over_time: [],
    };
  }

  const conditions: string[] = [...(options.extraReportConditions ?? [])];
  const params: Array<string> = [...(options.extraReportParams ?? [])];

  if (startIso) {
    conditions.push('r.submitted_at >= ?');
    params.push(startIso);
  }
  if (endIso) {
    conditions.push('r.submitted_at <= ?');
    params.push(endIso);
  }
  if (categoryId && categoryId !== 'all') {
    conditions.push('r.category_id = ?');
    params.push(categoryId);
  }
  if (status && status !== 'all' && ALL_REPORT_STATUSES.includes(status as ReportStatusValue)) {
    conditions.push('r.current_status = ?');
    params.push(status);
  }
  if (area && area !== 'all') {
    const likeArea = `%${escapeSqlLikePattern(area)}%`;
    conditions.push("lower(l.area_name) LIKE lower(?) ESCAPE '\\'");
    params.push(likeArea);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const reportRows = db
    .prepare(
      `SELECT
         r.report_id,
         r.category_id,
         c.category_name,
         r.current_status,
         r.submitted_at,
         l.area_name,
         l.latitude,
         l.longitude,
         a.severity_level,
         a.priority_score
       FROM problem_reports r
       JOIN categories c ON c.category_id = r.category_id
       JOIN location_data l ON l.location_id = r.location_id
       LEFT JOIN ai_analysis_records a ON a.analysis_id = (
         SELECT a2.analysis_id
         FROM ai_analysis_records a2
         WHERE a2.report_id = r.report_id
         ORDER BY a2.analyzed_at DESC, a2.rowid DESC
         LIMIT 1
       )
       ${whereClause}
       ORDER BY r.submitted_at ASC`
    )
    .all(...params) as unknown as Array<{
    report_id: string;
    category_id: string;
    category_name: string;
    current_status: ReportStatusValue;
    submitted_at: string;
    area_name: string;
    latitude: number;
    longitude: number;
    severity_level: SeverityLevelValue | null;
    priority_score: number | null;
  }>;

  let openReports = 0;
  let assignedReports = 0;
  let inProgressReports = 0;
  let resolvedReports = 0;
  let rejectedReports = 0;
  let prioritySum = 0;
  let priorityCount = 0;
  let waterloggingReports = 0;
  let hazardReports = 0;
  let highOrCriticalReports = 0;
  let mappedReportsCount = 0;
  let unmappedReportsCount = 0;

  const byStatus = createEmptyStatusRecord();

  const bySeverity: Record<SeverityLevelValue | 'unclassified', number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    unclassified: 0,
  };

  const byPriority: Record<PriorityLevel | 'unclassified', number> = {
    p1_urgent: 0,
    p2_high: 0,
    p3_normal: 0,
    p4_low: 0,
    unclassified: 0,
  };

  const categoryCounts = new Map<
    string,
    { category_id: string; category_name: BilingualText; count: number; resolved_count: number }
  >();
  const areaBuckets = new Map<string, AnalyticsAreaItemDto>();
  const trendMap = new Map<string, { date: string; submitted_count: number; resolved_count: number }>();

  for (const row of reportRows) {
    byStatus[row.current_status] += 1;

    if (
      row.current_status === 'submitted' ||
      row.current_status === 'validated' ||
      row.current_status === 'under_review'
    ) {
      openReports += 1;
    } else if (row.current_status === 'assigned') {
      assignedReports += 1;
    } else if (row.current_status === 'in_progress') {
      inProgressReports += 1;
    } else if (row.current_status === 'resolved') {
      resolvedReports += 1;
    } else if (row.current_status === 'rejected') {
      rejectedReports += 1;
    }

    const isCriticalOrHigh =
      row.severity_level === 'high' || row.severity_level === 'critical';
    if (row.severity_level) {
      bySeverity[row.severity_level] += 1;
      if (isCriticalOrHigh) {
        highOrCriticalReports += 1;
      }
    } else {
      bySeverity.unclassified += 1;
    }

    if (row.priority_score !== null) {
      const pLevel = getPriorityLevelFromScore(row.priority_score);
      byPriority[pLevel] += 1;
      prioritySum += row.priority_score;
      priorityCount += 1;
    } else {
      byPriority.unclassified += 1;
    }

    if (row.category_id === 'cat_waterlogging') {
      waterloggingReports += 1;
    }
    if (row.category_id === 'cat_hazard') {
      hazardReports += 1;
    }

    const coordCheck = validateCoordinates(row.latitude, row.longitude, {
      requireBangladeshBounds: true,
    });
    if (coordCheck.valid) {
      mappedReportsCount += 1;
    } else {
      unmappedReportsCount += 1;
    }

    const catMeta = getBilingualCategoryMeta(row.category_id);
    const catName = catMeta?.category_name ?? { bn: row.category_name, en: row.category_name };
    const existingCat = categoryCounts.get(row.category_id) ?? {
      category_id: row.category_id,
      category_name: catName,
      count: 0,
      resolved_count: 0,
    };
    existingCat.count += 1;
    if (row.current_status === 'resolved') {
      existingCat.resolved_count += 1;
    }
    categoryCounts.set(row.category_id, existingCat);

    const areaKey = row.area_name?.trim() || 'Unspecified';
    const areaEntry = areaBuckets.get(areaKey) ?? {
      area_name: areaKey,
      total_reports: 0,
      resolved_reports: 0,
      open_reports: 0,
      critical_high_reports: 0,
      mapped_reports: 0,
      unmapped_reports: 0,
    };
    areaEntry.total_reports += 1;
    if (row.current_status === 'resolved') {
      areaEntry.resolved_reports += 1;
    } else if (row.current_status !== 'rejected') {
      areaEntry.open_reports += 1;
    }
    if (isCriticalOrHigh) {
      areaEntry.critical_high_reports += 1;
    }
    if (coordCheck.valid) {
      areaEntry.mapped_reports += 1;
    } else {
      areaEntry.unmapped_reports += 1;
    }
    areaBuckets.set(areaKey, areaEntry);

    const bucketKey = toTrendBucketKey(row.submitted_at, granularity);
    if (bucketKey) {
      const trendEntry = trendMap.get(bucketKey) ?? {
        date: bucketKey,
        submitted_count: 0,
        resolved_count: 0,
      };
      trendEntry.submitted_count += 1;
      trendMap.set(bucketKey, trendEntry);
    }
  }

  // Attribute resolved counts to actual resolution date from report_history (deduplicated per report_id)
  const resolutionRows = db
    .prepare(
      `WITH filtered_reports AS (
         SELECT r.report_id, r.current_status
         FROM problem_reports r
         JOIN categories c ON c.category_id = r.category_id
         JOIN location_data l ON l.location_id = r.location_id
         LEFT JOIN ai_analysis_records a ON a.analysis_id = (
           SELECT a2.analysis_id
           FROM ai_analysis_records a2
           WHERE a2.report_id = r.report_id
           ORDER BY a2.analyzed_at DESC, a2.rowid DESC
           LIMIT 1
         )
         ${whereClause}
       ),
       ranked_resolutions AS (
         SELECT
           h.report_id,
           h.changed_at,
           ROW_NUMBER() OVER (
             PARTITION BY h.report_id
             ORDER BY h.changed_at DESC, h.rowid DESC
           ) AS rn
         FROM report_history h
         JOIN filtered_reports fr ON fr.report_id = h.report_id
         WHERE fr.current_status = 'resolved'
           AND h.new_status = 'resolved'
       )
       SELECT report_id, changed_at AS resolved_at
       FROM ranked_resolutions
       WHERE rn = 1`
    )
    .all(...params) as unknown as Array<{
    report_id: string;
    resolved_at: string;
  }>;

  for (const resRow of resolutionRows) {
    const resolvedBucketKey = toTrendBucketKey(resRow.resolved_at, granularity);
    if (!resolvedBucketKey) continue;
    const trendEntry = trendMap.get(resolvedBucketKey) ?? {
      date: resolvedBucketKey,
      submitted_count: 0,
      resolved_count: 0,
    };
    trendEntry.resolved_count += 1;
    trendMap.set(resolvedBucketKey, trendEntry);
  }

  // Telemetry stats (when permitted for role scope)
  const iotAnalytics = options.includeIotAnalytics
    ? buildIotAnalytics(db, startIso, endIso, granularity)
    : null;

  const waterStats = iotAnalytics?.by_sensor_type.find((t) => t.sensor_type === 'water_depth');
  const hazardSensorTotal = iotAnalytics
    ? iotAnalytics.by_sensor_type
        .filter((t) => t.sensor_type !== 'water_depth')
        .reduce((acc, t) => acc + t.reading_count, 0)
    : 0;

  // Maintenance team workload aggregated strictly within permitted role scope
  let maintenanceWorkload: AnalyticsSummaryDto['maintenance_workload'] = [];
  if (options.includeAllMaintenanceWorkload || options.onlyMaintenanceUserId) {
    const userFilterCond = options.onlyMaintenanceUserId ? 'AND u.user_id = ?' : '';
    const workloadParams = options.onlyMaintenanceUserId
      ? [...params, options.onlyMaintenanceUserId]
      : params;

    const workloadRows = db
      .prepare(
        `WITH filtered_reports AS (
           SELECT r.report_id, r.current_status
           FROM problem_reports r
           JOIN categories c ON c.category_id = r.category_id
           JOIN location_data l ON l.location_id = r.location_id
           LEFT JOIN ai_analysis_records a ON a.analysis_id = (
             SELECT a2.analysis_id
             FROM ai_analysis_records a2
             WHERE a2.report_id = r.report_id
             ORDER BY a2.analyzed_at DESC, a2.rowid DESC
             LIMIT 1
           )
           ${whereClause}
         )
         SELECT
           u.user_id,
           u.full_name,
           u.account_status,
           SUM(CASE WHEN fr.report_id IS NOT NULL AND ma.assignment_status = 'pending' THEN 1 ELSE 0 END) AS pending_count,
           SUM(CASE WHEN fr.report_id IS NOT NULL AND ma.assignment_status = 'accepted' THEN 1 ELSE 0 END) AS accepted_count,
           SUM(CASE WHEN fr.report_id IS NOT NULL AND ma.assignment_status = 'in_progress' THEN 1 ELSE 0 END) AS in_progress_count,
           SUM(CASE WHEN fr.report_id IS NOT NULL AND ma.assignment_status = 'completed' THEN 1 ELSE 0 END) AS completed_count,
           SUM(CASE WHEN fr.report_id IS NOT NULL AND ma.assignment_status = 'completed' AND fr.current_status = 'resolved' THEN 1 ELSE 0 END) AS verified_resolved_count,
           COUNT(fr.report_id) AS total_assignments
         FROM user_accounts u
         LEFT JOIN maintenance_assignments ma ON ma.assigned_to = u.user_id
         LEFT JOIN filtered_reports fr ON fr.report_id = ma.report_id
         WHERE u.role = 'maintenance_team'
           ${userFilterCond}
         GROUP BY u.user_id, u.full_name, u.account_status
         ORDER BY total_assignments DESC, u.full_name ASC`
      )
      .all(...workloadParams) as unknown as Array<{
      user_id: string;
      full_name: string;
      account_status: string;
      pending_count: number | null;
      accepted_count: number | null;
      in_progress_count: number | null;
      completed_count: number | null;
      verified_resolved_count: number | null;
      total_assignments: number | null;
    }>;

    maintenanceWorkload = workloadRows.map((w) => ({
      user_id: w.user_id,
      full_name: w.full_name,
      account_status: w.account_status,
      pending_count: Number(w.pending_count ?? 0),
      accepted_count: Number(w.accepted_count ?? 0),
      in_progress_count: Number(w.in_progress_count ?? 0),
      completed_count: Number(w.completed_count ?? 0),
      verified_resolved_count: Number(w.verified_resolved_count ?? 0),
      total_assignments: Number(w.total_assignments ?? 0),
    }));
  }

  // Distinct available areas scoped to the role's permitted report rows
  const baseAreaConditions = options.extraReportConditions ?? [];
  const baseAreaParams = options.extraReportParams ?? [];
  const baseAreaWhere =
    baseAreaConditions.length > 0 ? `WHERE ${baseAreaConditions.join(' AND ')}` : '';
  const availableAreaRows = db
    .prepare(
      `SELECT DISTINCT l.area_name
       FROM problem_reports r
       JOIN location_data l ON l.location_id = r.location_id
       LEFT JOIN ai_analysis_records a ON a.analysis_id = (
         SELECT a2.analysis_id
         FROM ai_analysis_records a2
         WHERE a2.report_id = r.report_id
         ORDER BY a2.analyzed_at DESC, a2.rowid DESC
         LIMIT 1
       )
       ${baseAreaWhere}
       ORDER BY l.area_name ASC`
    )
    .all(...baseAreaParams) as Array<{ area_name: string }>;

  let nearbyPublicAreas: AnalyticsSummaryDto['nearby_public_areas'];
  if (options.includeNearbyPublicAreas) {
    const publicAreaRows = db
      .prepare(
        `SELECT
           l.area_name,
           COUNT(*) AS total_reports,
           SUM(CASE WHEN r.current_status = 'resolved' THEN 1 ELSE 0 END) AS resolved_reports
         FROM problem_reports r
         JOIN location_data l ON l.location_id = r.location_id
         GROUP BY l.area_name
         ORDER BY total_reports DESC, l.area_name ASC
         LIMIT 5`
      )
      .all() as Array<{ area_name: string; total_reports: number; resolved_reports: number }>;

    nearbyPublicAreas = publicAreaRows.map((row) => ({
      area_name: row.area_name,
      total_reports: Number(row.total_reports ?? 0),
      resolved_reports: Number(row.resolved_reports ?? 0),
    }));
  }

  const totalReports = reportRows.length;
  const resolutionRate =
    totalReports > 0 ? Math.round((resolvedReports / totalReports) * 100) : 0;

  return {
    chart_scope: options.chartScope,
    filters_applied: {
      date_from: filters?.date_from?.trim() || null,
      date_to: filters?.date_to?.trim() || null,
      category_id: categoryId && categoryId !== 'all' ? categoryId : null,
      status: status && status !== 'all' ? status : null,
      area: area && area !== 'all' ? area : null,
      granularity,
    },
    categories: listCategories(db),
    available_areas: availableAreaRows.map((a) => a.area_name),
    summary: {
      total_reports: totalReports,
      open_reports: openReports,
      assigned_reports: assignedReports,
      in_progress_reports: inProgressReports,
      resolved_reports: resolvedReports,
      rejected_reports: rejectedReports,
      resolution_rate_percent: resolutionRate,
      average_priority_score:
        priorityCount > 0 ? Math.round(prioritySum / priorityCount) : null,
    },
    by_status: byStatus,
    by_category: Array.from(categoryCounts.values()).sort((a, b) => b.count - a.count),
    by_severity: bySeverity,
    by_priority: byPriority,
    by_area: Array.from(areaBuckets.values()).sort(
      (a, b) => b.total_reports - a.total_reports || a.area_name.localeCompare(b.area_name)
    ),
    ...(nearbyPublicAreas ? { nearby_public_areas: nearbyPublicAreas } : {}),
    map_coverage: {
      mapped_reports: mappedReportsCount,
      unmapped_reports: unmappedReportsCount,
    },
    waterlogging_and_hazards: {
      waterlogging_reports: waterloggingReports,
      hazard_reports: hazardReports,
      high_or_critical_reports: highOrCriticalReports,
      water_depth_readings_total: waterStats?.reading_count ?? 0,
      water_depth_elevated_or_critical: waterStats?.elevated_count ?? 0,
      hazard_sensor_readings_total: hazardSensorTotal,
      has_simulated_telemetry: (iotAnalytics?.simulated_sensors ?? 0) > 0,
    },
    iot_analytics: iotAnalytics,
    maintenance_workload: maintenanceWorkload,
    trends_over_time: Array.from(trendMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
  };
}

export function getAnalyticsSummary(
  db: DatabaseSync,
  actor: PublicUserAccount,
  filters?: {
    date_from?: string;
    date_to?: string;
    category_id?: string;
    status?: string;
    area?: string;
    granularity?: string;
  }
): AnalyticsSummaryDto {
  if (!ANALYTICS_VIEW_ROLES.includes(actor.role)) {
    throw new AnalyticsGovernanceError(
      403,
      'FORBIDDEN_ROLE',
      'Only Municipal Authority, Traffic & Safety Authority, or Administrator may view analytics.'
    );
  }

  return computeAnalyticsDataset(db, filters, {
    chartScope:
      actor.role === 'administrator'
        ? 'admin_system_overview'
        : actor.role === 'traffic_safety'
          ? 'traffic_hazard_analytics'
          : 'municipal_operations',
    includeAllMaintenanceWorkload: true,
    includeIotAnalytics: true,
  });
}

export function getRoleScopedAnalyticsCharts(
  db: DatabaseSync,
  actor: PublicUserAccount,
  filters?: {
    date_from?: string;
    date_to?: string;
    category_id?: string;
    status?: string;
    area?: string;
    granularity?: string;
  }
): AnalyticsSummaryDto {
  if (!ALL_SRS_ROLES.includes(actor.role)) {
    throw new AnalyticsGovernanceError(403, 'FORBIDDEN_ROLE', 'Invalid user role.');
  }

  switch (actor.role) {
    case 'citizen':
      return computeAnalyticsDataset(db, filters, {
        chartScope: 'citizen_own_analytics',
        extraReportConditions: ['r.user_id = ?'],
        extraReportParams: [actor.user_id],
        includeAllMaintenanceWorkload: false,
        includeIotAnalytics: false,
        includeNearbyPublicAreas: true,
      });

    case 'maintenance_team':
      return computeAnalyticsDataset(db, filters, {
        chartScope: 'maintenance_own_performance',
        extraReportConditions: [
          'EXISTS (SELECT 1 FROM maintenance_assignments ma_scope WHERE ma_scope.report_id = r.report_id AND ma_scope.assigned_to = ?)',
        ],
        extraReportParams: [actor.user_id],
        includeAllMaintenanceWorkload: false,
        onlyMaintenanceUserId: actor.user_id,
        includeIotAnalytics: false,
      });

    case 'iot_data_team':
      return computeAnalyticsDataset(db, filters, {
        chartScope: 'iot_telemetry_only',
        includeAllMaintenanceWorkload: false,
        includeIotAnalytics: true,
        iotOnlyMode: true,
      });

    case 'traffic_safety':
      return computeAnalyticsDataset(db, filters, {
        chartScope: 'traffic_hazard_analytics',
        extraReportConditions: [
          "(r.category_id IN ('cat_hazard', 'cat_waterlogging', 'cat_pothole', 'cat_streetlight') OR a.severity_level IN ('high', 'critical'))",
        ],
        extraReportParams: [],
        includeAllMaintenanceWorkload: false,
        includeIotAnalytics: true,
      });

    case 'municipal_authority':
      return computeAnalyticsDataset(db, filters, {
        chartScope: 'municipal_operations',
        includeAllMaintenanceWorkload: true,
        includeIotAnalytics: true,
      });

    case 'administrator':
      return computeAnalyticsDataset(db, filters, {
        chartScope: 'admin_system_overview',
        includeAllMaintenanceWorkload: true,
        includeIotAnalytics: true,
      });
  }
}

// FR28: Administrator Audit Trail over append-only report_history & governance audit log
export function listAdminAuditHistory(
  db: DatabaseSync,
  actor: PublicUserAccount,
  filters?: {
    report_id?: string;
    status?: string;
    role?: string;
    q?: string;
    source?: string;
    action_type?: string;
    limit?: number;
  }
): AdminAuditHistoryResponseDto {
  if (actor.role !== 'administrator') {
    throw new AnalyticsGovernanceError(
      403,
      'FORBIDDEN_ROLE',
      'Only Administrator accounts may access system-wide audit history.'
    );
  }

  const source = filters?.source?.trim() ?? 'all';
  const reportId = filters?.report_id?.trim() ?? '';
  const status = filters?.status?.trim() ?? '';
  const role = filters?.role?.trim() ?? '';
  const q = filters?.q?.trim() ?? '';
  const actionType = filters?.action_type?.trim() ?? '';
  const limitRaw = filters?.limit ?? 100;
  const limit = Math.min(250, Math.max(1, Number.isFinite(limitRaw) ? limitRaw : 100));

  let rows: Array<Omit<AdminAuditHistoryEntryDto, 'category_name'> & { category_name: string }> =
    [];

  if (source !== 'governance') {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (reportId) {
      conditions.push('upper(h.report_id) = upper(?)');
      params.push(reportId);
    }

    if (status && status !== 'all' && ALL_REPORT_STATUSES.includes(status as ReportStatusValue)) {
      conditions.push('h.new_status = ?');
      params.push(status);
    }

    if (role && role !== 'all') {
      conditions.push('u.role = ?');
      params.push(role);
    }

    if (q) {
      const likeTerm = `%${escapeSqlLikePattern(q)}%`;
      conditions.push(
        "(upper(h.report_id) LIKE upper(?) ESCAPE '\\' OR lower(h.remarks) LIKE lower(?) ESCAPE '\\' OR lower(u.full_name) LIKE lower(?) ESCAPE '\\' OR lower(r.title) LIKE lower(?) ESCAPE '\\')"
      );
      params.push(likeTerm, likeTerm, likeTerm, likeTerm);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    params.push(limit);

    rows = db
      .prepare(
        `SELECT
           h.history_id, h.report_id, r.title AS report_title, r.category_id, c.category_name,
           l.area_name, r.current_status AS current_report_status,
           h.changed_by, u.full_name AS changed_by_name, u.role AS changed_by_role,
           h.previous_status, h.new_status, h.remarks, h.changed_at
         FROM report_history h
         JOIN problem_reports r ON r.report_id = h.report_id
         JOIN categories c ON c.category_id = r.category_id
         JOIN location_data l ON l.location_id = r.location_id
         JOIN user_accounts u ON u.user_id = h.changed_by
         ${whereClause}
         ORDER BY h.changed_at DESC, h.rowid DESC
         LIMIT ?`
      )
      .all(...params) as unknown as Array<
      Omit<AdminAuditHistoryEntryDto, 'category_name'> & { category_name: string }
    >;
  }

  const allGovernanceEntries = readGovernanceAuditEntries(db);
  const filteredGovernanceEntries =
    source === 'report_history' || (status && status !== 'all')
      ? []
      : allGovernanceEntries
          .filter((entry) => {
            if (reportId && entry.target_entity_id.toUpperCase() !== reportId.toUpperCase()) {
              return false;
            }
            if (role && role !== 'all' && entry.actor_role !== role) {
              return false;
            }
            if (actionType && actionType !== 'all' && entry.action_type !== actionType) {
              return false;
            }
            if (q) {
              const needle = q.toLowerCase();
              const haystack = [
                entry.audit_id,
                entry.action_type,
                entry.target_entity_id,
                entry.actor_name,
                entry.summary,
                entry.correlation_id ?? '',
              ]
                .join(' ')
                .toLowerCase();
              if (!haystack.includes(needle)) {
                return false;
              }
            }
            return true;
          })
          .slice(0, limit);

  const totalsRow = db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM report_history) AS total_history_records,
         (SELECT COUNT(DISTINCT report_id) FROM report_history) AS total_reports_tracked,
         (SELECT COUNT(*) FROM user_accounts WHERE account_status = 'active') AS active_users_count,
         (SELECT COUNT(*) FROM user_accounts WHERE account_status = 'suspended') AS suspended_users_count,
         (SELECT COUNT(*) FROM user_accounts WHERE account_status = 'pending') AS pending_users_count`
    )
    .get() as {
    total_history_records: number;
    total_reports_tracked: number;
    active_users_count: number;
    suspended_users_count: number;
    pending_users_count: number;
  };

  const totalHistoryRecords = Number(totalsRow.total_history_records ?? 0);
  const totalGovernanceRecords = allGovernanceEntries.length;

  return {
    entries: rows.map((row) => {
      const catMeta = getBilingualCategoryMeta(row.category_id);
      return {
        ...row,
        category_name: catMeta?.category_name ?? { bn: row.category_name, en: row.category_name },
      };
    }),
    governance_entries: filteredGovernanceEntries,
    summary: {
      total_history_records: totalHistoryRecords,
      total_governance_records: totalGovernanceRecords,
      total_combined_records: totalHistoryRecords + totalGovernanceRecords,
      total_reports_tracked: Number(totalsRow.total_reports_tracked ?? 0),
      active_users_count: Number(totalsRow.active_users_count ?? 0),
      suspended_users_count: Number(totalsRow.suspended_users_count ?? 0),
      pending_users_count: Number(totalsRow.pending_users_count ?? 0),
    },
  };
}
