import type { AppDatabase } from '../db/types.ts';
import { getBilingualCategoryMeta } from '../../shared/categories.ts';
import type { BilingualText, PriorityLevel } from '../../src/types/domain.ts';
import {
  ALL_SRS_ROLES,
  getPriorityLevelFromScore,
  type ReportStatusValue,
  type SensorSourceTypeValue,
  type SensorStatusValue,
  type SensorTypeValue,
  type SeverityLevelValue,
  type SrsRoleValue,
} from '../validation/validators.ts';
import type { PublicUserAccount } from './authService.ts';
import { getTelemetryOrigin, type TelemetryOrigin } from './iotService.ts';
import type { AssignmentStatusValue } from '../../shared/workflow.ts';
import { countGovernanceAuditEntries } from '../security/governanceAudit.ts';

export class DashboardServiceError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export type DashboardKpiMetricKey =
  | 'my_total_reports'
  | 'my_open_reports'
  | 'my_active_reports'
  | 'my_resolved_reports'
  | 'total_reports'
  | 'awaiting_assignment'
  | 'active_maintenance'
  | 'resolved_reports'
  | 'assigned_tasks'
  | 'pending_inspection'
  | 'in_progress_tasks'
  | 'completed_tasks'
  | 'waterlogging_reports'
  | 'hazard_high_risk'
  | 'iot_nodes_online'
  | 'unread_alerts'
  | 'registered_users'
  | 'audit_history_records'
  | 'registered_sensors'
  | 'ingested_readings'
  | 'ai_analyses';

export interface DashboardKpiCardDto {
  key: DashboardKpiMetricKey;
  value: number;
  total?: number;
  secondary_value?: number;
  fr_ref: string;
}

export interface DashboardReportItemDto {
  kind: 'report';
  report_id: string;
  title: string;
  category_id: string;
  category_name: BilingualText;
  current_status: ReportStatusValue;
  submitted_at: string;
  area_name: string;
  latitude: number;
  longitude: number;
  severity_level: SeverityLevelValue | null;
  priority_score: number | null;
  priority_level: PriorityLevel | null;
  target_page: 'track_reports' | 'authority_review' | 'waterlogging_hazards' | 'smart_map';
}

export interface DashboardAssignmentItemDto {
  kind: 'assignment';
  assignment_id: string;
  report_id: string;
  title: string;
  category_id: string;
  category_name: BilingualText;
  assignment_status: AssignmentStatusValue;
  report_status: ReportStatusValue;
  assigned_at: string;
  due_date: string;
  area_name: string;
  latitude: number;
  longitude: number;
  severity_level: SeverityLevelValue | null;
  priority_score: number | null;
  priority_level: PriorityLevel | null;
  target_page: 'maintenance_queue';
}

export interface DashboardSensorItemDto {
  kind: 'sensor';
  sensor_id: string;
  sensor_type: SensorTypeValue;
  source_type: SensorSourceTypeValue;
  sensor_status: SensorStatusValue;
  is_simulated: boolean;
  telemetry_origin: TelemetryOrigin;
  area_name: string;
  latitude: number;
  longitude: number;
  last_reading: {
    reading_id: string;
    data_type: string;
    value: number;
    unit: string;
    received_at: string;
  } | null;
  target_page: 'iot_ingestion';
}

export type DashboardOverviewItemDto =
  | DashboardReportItemDto
  | DashboardAssignmentItemDto
  | DashboardSensorItemDto;

export interface DashboardOverviewDto {
  role: SrsRoleValue;
  scope:
    | 'citizen_own_reports'
    | 'municipal_operations'
    | 'maintenance_assigned_tasks'
    | 'traffic_safety_monitoring'
    | 'admin_system_overview'
    | 'iot_telemetry_registry';
  queue_type: 'reports' | 'assignments' | 'sensors';
  has_simulated_telemetry: boolean;
  kpis: DashboardKpiCardDto[];
  items: DashboardOverviewItemDto[];
}

function resolveCategoryName(categoryId: string, fallbackName: string): BilingualText {
  const meta = getBilingualCategoryMeta(categoryId);
  return meta?.category_name ?? { bn: fallbackName, en: fallbackName };
}

interface RawDashboardReportRow {
  report_id: string;
  title: string;
  category_id: string;
  category_name: string;
  current_status: ReportStatusValue;
  submitted_at: string;
  area_name: string;
  latitude: number;
  longitude: number;
  severity_level: SeverityLevelValue | null;
  priority_score: number | null;
}

function mapReportItem(
  row: RawDashboardReportRow,
  targetPage: DashboardReportItemDto['target_page']
): DashboardReportItemDto {
  const priorityScore = row.priority_score !== null ? Number(row.priority_score) : null;
  return {
    kind: 'report',
    report_id: row.report_id,
    title: row.title,
    category_id: row.category_id,
    category_name: resolveCategoryName(row.category_id, row.category_name),
    current_status: row.current_status,
    submitted_at: row.submitted_at,
    area_name: row.area_name,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    severity_level: row.severity_level,
    priority_score: priorityScore,
    priority_level: priorityScore !== null ? getPriorityLevelFromScore(priorityScore) : null,
    target_page: targetPage,
  };
}

export async function getRoleDashboardOverview(
  db: AppDatabase,
  actor: PublicUserAccount
): Promise<DashboardOverviewDto> {
  if (!ALL_SRS_ROLES.includes(actor.role)) {
    throw new DashboardServiceError(403, 'FORBIDDEN_ROLE', 'Invalid user role for dashboard access.');
  }

  switch (actor.role) {
    case 'citizen': {
      const [stats, rows] = await Promise.all([
        db.get<{
          total_reports: number;
          open_reports: number;
          active_reports: number;
          resolved_reports: number;
        }>(
          `SELECT
             COUNT(*) AS total_reports,
             COALESCE(SUM(CASE WHEN current_status IN ('submitted', 'validated', 'under_review') THEN 1 ELSE 0 END), 0) AS open_reports,
             COALESCE(SUM(CASE WHEN current_status IN ('assigned', 'in_progress') THEN 1 ELSE 0 END), 0) AS active_reports,
             COALESCE(SUM(CASE WHEN current_status = 'resolved' THEN 1 ELSE 0 END), 0) AS resolved_reports
           FROM problem_reports
           WHERE user_id = ?`,
          actor.user_id
        ),
        db.all<RawDashboardReportRow>(
          `SELECT
             r.report_id, r.title, r.category_id, c.category_name, r.current_status, r.submitted_at,
             l.area_name, l.latitude, l.longitude,
             a.severity_level, a.priority_score
           FROM problem_reports r
           JOIN categories c ON c.category_id = r.category_id
           JOIN location_data l ON l.location_id = r.location_id
           LEFT JOIN ai_analysis_records a ON a.analysis_id = (
             SELECT a2.analysis_id
             FROM ai_analysis_records a2
             WHERE a2.report_id = r.report_id
             ORDER BY a2.analyzed_at DESC, a2.analysis_id DESC
             LIMIT 1
           )
           WHERE r.user_id = ?
           ORDER BY r.submitted_at DESC, r.report_id DESC
           LIMIT 8`,
          actor.user_id
        ),
      ]);

      return {
        role: actor.role,
        scope: 'citizen_own_reports',
        queue_type: 'reports',
        has_simulated_telemetry: false,
        kpis: [
          {
            key: 'my_total_reports',
            value: Number(stats?.total_reports ?? 0),
            fr_ref: 'FR4 · FR23',
          },
          {
            key: 'my_open_reports',
            value: Number(stats?.open_reports ?? 0),
            fr_ref: 'FR23',
          },
          {
            key: 'my_active_reports',
            value: Number(stats?.active_reports ?? 0),
            fr_ref: 'FR23 · FR25',
          },
          {
            key: 'my_resolved_reports',
            value: Number(stats?.resolved_reports ?? 0),
            fr_ref: 'FR26',
          },
        ],
        items: rows.map((row) => mapReportItem(row, 'track_reports')),
      };
    }

    case 'municipal_authority': {
      const [reportStats, maintStats, rows] = await Promise.all([
        db.get<{
          total_reports: number;
          awaiting_assignment: number;
          resolved_reports: number;
        }>(
          `SELECT
             COUNT(*) AS total_reports,
             COALESCE(SUM(CASE WHEN current_status IN ('submitted', 'validated', 'under_review') THEN 1 ELSE 0 END), 0) AS awaiting_assignment,
             COALESCE(SUM(CASE WHEN current_status = 'resolved' THEN 1 ELSE 0 END), 0) AS resolved_reports
           FROM problem_reports`
        ),
        db.get<{
          active_assignments: number;
          awaiting_verification: number;
        }>(
          `SELECT
             COALESCE(SUM(CASE WHEN ma.assignment_status IN ('pending', 'accepted', 'in_progress') THEN 1 ELSE 0 END), 0) AS active_assignments,
             COALESCE(SUM(CASE WHEN ma.assignment_status = 'completed' AND r.current_status != 'resolved' THEN 1 ELSE 0 END), 0) AS awaiting_verification
           FROM maintenance_assignments ma
           JOIN problem_reports r ON r.report_id = ma.report_id`
        ),
        db.all<RawDashboardReportRow>(
          `SELECT
             r.report_id, r.title, r.category_id, c.category_name, r.current_status, r.submitted_at,
             l.area_name, l.latitude, l.longitude,
             a.severity_level, a.priority_score
           FROM problem_reports r
           JOIN categories c ON c.category_id = r.category_id
           JOIN location_data l ON l.location_id = r.location_id
           LEFT JOIN ai_analysis_records a ON a.analysis_id = (
             SELECT a2.analysis_id
             FROM ai_analysis_records a2
             WHERE a2.report_id = r.report_id
             ORDER BY a2.analyzed_at DESC, a2.analysis_id DESC
             LIMIT 1
           )
           ORDER BY
             CASE WHEN r.current_status IN ('resolved', 'rejected') THEN 1 ELSE 0 END ASC,
             COALESCE(a.priority_score, 0) DESC,
             r.submitted_at DESC,
             r.report_id DESC
           LIMIT 8`
        ),
      ]);

      return {
        role: actor.role,
        scope: 'municipal_operations',
        queue_type: 'reports',
        has_simulated_telemetry: false,
        kpis: [
          {
            key: 'total_reports',
            value: Number(reportStats?.total_reports ?? 0),
            fr_ref: 'FR9 · FR27',
          },
          {
            key: 'awaiting_assignment',
            value: Number(reportStats?.awaiting_assignment ?? 0),
            fr_ref: 'FR9 · FR24',
          },
          {
            key: 'active_maintenance',
            value: Number(maintStats?.active_assignments ?? 0),
            secondary_value: Number(maintStats?.awaiting_verification ?? 0),
            fr_ref: 'FR24–FR26',
          },
          {
            key: 'resolved_reports',
            value: Number(reportStats?.resolved_reports ?? 0),
            fr_ref: 'FR26',
          },
        ],
        items: rows.map((row) => mapReportItem(row, 'authority_review')),
      };
    }

    case 'maintenance_team': {
      const [taskStats, rows] = await Promise.all([
        db.get<{
          total_assigned: number;
          pending_inspection: number;
          in_progress_tasks: number;
          completed_tasks: number;
          verified_resolved: number;
        }>(
          `SELECT
             COUNT(*) AS total_assigned,
             COALESCE(SUM(CASE WHEN ma.assignment_status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_inspection,
             COALESCE(SUM(CASE WHEN ma.assignment_status IN ('accepted', 'in_progress') THEN 1 ELSE 0 END), 0) AS in_progress_tasks,
             COALESCE(SUM(CASE WHEN ma.assignment_status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_tasks,
             COALESCE(SUM(CASE WHEN ma.assignment_status = 'completed' AND r.current_status = 'resolved' THEN 1 ELSE 0 END), 0) AS verified_resolved
           FROM maintenance_assignments ma
           JOIN problem_reports r ON r.report_id = ma.report_id
           WHERE ma.assigned_to = ?`,
          actor.user_id
        ),
        db.all<{
          assignment_id: string;
          report_id: string;
          assignment_status: AssignmentStatusValue;
          assigned_at: string;
          due_date: string;
          title: string;
          category_id: string;
          category_name: string;
          report_status: ReportStatusValue;
          area_name: string;
          latitude: number;
          longitude: number;
          severity_level: SeverityLevelValue | null;
          priority_score: number | null;
        }>(
          `SELECT
             ma.assignment_id, ma.report_id, ma.assignment_status, ma.assigned_at, ma.due_date,
             r.title, r.category_id, c.category_name, r.current_status AS report_status,
             l.area_name, l.latitude, l.longitude,
             a.severity_level, a.priority_score
           FROM maintenance_assignments ma
           JOIN problem_reports r ON r.report_id = ma.report_id
           JOIN categories c ON c.category_id = r.category_id
           JOIN location_data l ON l.location_id = r.location_id
           LEFT JOIN ai_analysis_records a ON a.analysis_id = (
             SELECT a2.analysis_id
             FROM ai_analysis_records a2
             WHERE a2.report_id = r.report_id
             ORDER BY a2.analyzed_at DESC, a2.analysis_id DESC
             LIMIT 1
           )
           WHERE ma.assigned_to = ?
           ORDER BY
             CASE WHEN ma.assignment_status = 'completed' THEN 1 ELSE 0 END ASC,
             ma.due_date ASC,
             ma.assigned_at DESC,
             ma.assignment_id DESC
           LIMIT 8`,
          actor.user_id
        ),
      ]);

      return {
        role: actor.role,
        scope: 'maintenance_assigned_tasks',
        queue_type: 'assignments',
        has_simulated_telemetry: false,
        kpis: [
          {
            key: 'assigned_tasks',
            value: Number(taskStats?.total_assigned ?? 0),
            fr_ref: 'FR24',
          },
          {
            key: 'pending_inspection',
            value: Number(taskStats?.pending_inspection ?? 0),
            fr_ref: 'FR25',
          },
          {
            key: 'in_progress_tasks',
            value: Number(taskStats?.in_progress_tasks ?? 0),
            fr_ref: 'FR25',
          },
          {
            key: 'completed_tasks',
            value: Number(taskStats?.completed_tasks ?? 0),
            secondary_value: Number(taskStats?.verified_resolved ?? 0),
            fr_ref: 'FR26',
          },
        ],
        items: rows.map((row) => {
          const priorityScore = row.priority_score !== null ? Number(row.priority_score) : null;
          return {
            kind: 'assignment',
            assignment_id: row.assignment_id,
            report_id: row.report_id,
            title: row.title,
            category_id: row.category_id,
            category_name: resolveCategoryName(row.category_id, row.category_name),
            assignment_status: row.assignment_status,
            report_status: row.report_status,
            assigned_at: row.assigned_at,
            due_date: row.due_date,
            area_name: row.area_name,
            latitude: Number(row.latitude),
            longitude: Number(row.longitude),
            severity_level: row.severity_level,
            priority_score: priorityScore,
            priority_level:
              priorityScore !== null ? getPriorityLevelFromScore(priorityScore) : null,
            target_page: 'maintenance_queue',
          };
        }),
      };
    }

    case 'traffic_safety': {
      const [monitoringStats, sensorStats, alertStats, rows] = await Promise.all([
        db.get<{
          waterlogging_reports: number;
          hazard_high_risk: number;
        }>(
          `SELECT
             COALESCE(SUM(CASE WHEN r.category_id = 'cat_waterlogging' THEN 1 ELSE 0 END), 0) AS waterlogging_reports,
             COALESCE(SUM(CASE WHEN r.category_id = 'cat_hazard' OR a.severity_level IN ('high', 'critical') THEN 1 ELSE 0 END), 0) AS hazard_high_risk
           FROM problem_reports r
           LEFT JOIN ai_analysis_records a ON a.analysis_id = (
             SELECT a2.analysis_id
             FROM ai_analysis_records a2
             WHERE a2.report_id = r.report_id
             ORDER BY a2.analyzed_at DESC, a2.analysis_id DESC
             LIMIT 1
           )`
        ),
        db.get<{
          total_sensors: number;
          online_sensors: number;
          simulated_sensors: number;
        }>(
          `SELECT
             COUNT(*) AS total_sensors,
             COALESCE(SUM(CASE WHEN sensor_status = 'online' THEN 1 ELSE 0 END), 0) AS online_sensors,
             COALESCE(SUM(CASE WHEN source_type = 'simulated_iot' THEN 1 ELSE 0 END), 0) AS simulated_sensors
           FROM iot_sensors`
        ),
        db.get<{ unread_alerts: number }>(
          `SELECT COUNT(*) AS unread_alerts
           FROM alert_records
           WHERE user_id = ? AND is_read = 0`,
          actor.user_id
        ),
        db.all<RawDashboardReportRow>(
          `SELECT
             r.report_id, r.title, r.category_id, c.category_name, r.current_status, r.submitted_at,
             l.area_name, l.latitude, l.longitude,
             a.severity_level, a.priority_score
           FROM problem_reports r
           JOIN categories c ON c.category_id = r.category_id
           JOIN location_data l ON l.location_id = r.location_id
           LEFT JOIN ai_analysis_records a ON a.analysis_id = (
             SELECT a2.analysis_id
             FROM ai_analysis_records a2
             WHERE a2.report_id = r.report_id
             ORDER BY a2.analyzed_at DESC, a2.analysis_id DESC
             LIMIT 1
           )
           ORDER BY
             CASE WHEN r.category_id IN ('cat_waterlogging', 'cat_hazard') OR a.severity_level IN ('high', 'critical') THEN 0 ELSE 1 END ASC,
             COALESCE(a.priority_score, 0) DESC,
             r.submitted_at DESC,
             r.report_id DESC
           LIMIT 8`
        ),
      ]);

      return {
        role: actor.role,
        scope: 'traffic_safety_monitoring',
        queue_type: 'reports',
        has_simulated_telemetry: Number(sensorStats?.simulated_sensors ?? 0) > 0,
        kpis: [
          {
            key: 'waterlogging_reports',
            value: Number(monitoringStats?.waterlogging_reports ?? 0),
            fr_ref: 'FR18',
          },
          {
            key: 'hazard_high_risk',
            value: Number(monitoringStats?.hazard_high_risk ?? 0),
            fr_ref: 'FR19',
          },
          {
            key: 'iot_nodes_online',
            value: Number(sensorStats?.online_sensors ?? 0),
            total: Number(sensorStats?.total_sensors ?? 0),
            secondary_value: Number(sensorStats?.simulated_sensors ?? 0),
            fr_ref: 'FR11 · FR18',
          },
          {
            key: 'unread_alerts',
            value: Number(alertStats?.unread_alerts ?? 0),
            fr_ref: 'FR22',
          },
        ],
        items: rows.map((row) => mapReportItem(row, 'waterlogging_hazards')),
      };
    }

    case 'administrator': {
      const [reportStats, userStats, sensorStats, historyStats, governanceCount, rows] =
        await Promise.all([
          db.get<{ total_reports: number; resolved_reports: number }>(
            `SELECT
               COUNT(*) AS total_reports,
               COALESCE(SUM(CASE WHEN current_status = 'resolved' THEN 1 ELSE 0 END), 0) AS resolved_reports
             FROM problem_reports`
          ),
          db.get<{ total_users: number; active_users: number }>(
            `SELECT
               COUNT(*) AS total_users,
               COALESCE(SUM(CASE WHEN account_status = 'active' THEN 1 ELSE 0 END), 0) AS active_users
             FROM user_accounts`
          ),
          db.get<{
            total_sensors: number;
            online_sensors: number;
            simulated_sensors: number;
          }>(
            `SELECT
               COUNT(*) AS total_sensors,
               COALESCE(SUM(CASE WHEN sensor_status = 'online' THEN 1 ELSE 0 END), 0) AS online_sensors,
               COALESCE(SUM(CASE WHEN source_type = 'simulated_iot' THEN 1 ELSE 0 END), 0) AS simulated_sensors
             FROM iot_sensors`
          ),
          db.get<{ total_history_records: number }>(
            `SELECT COUNT(*) AS total_history_records FROM report_history`
          ),
          countGovernanceAuditEntries(db),
          db.all<RawDashboardReportRow>(
            `SELECT
               r.report_id, r.title, r.category_id, c.category_name, r.current_status, r.submitted_at,
               l.area_name, l.latitude, l.longitude,
               a.severity_level, a.priority_score
             FROM problem_reports r
             JOIN categories c ON c.category_id = r.category_id
             JOIN location_data l ON l.location_id = r.location_id
             LEFT JOIN ai_analysis_records a ON a.analysis_id = (
               SELECT a2.analysis_id
               FROM ai_analysis_records a2
               WHERE a2.report_id = r.report_id
               ORDER BY a2.analyzed_at DESC, a2.analysis_id DESC
               LIMIT 1
             )
             ORDER BY r.submitted_at DESC, r.report_id DESC
             LIMIT 8`
          ),
        ]);

      return {
        role: actor.role,
        scope: 'admin_system_overview',
        queue_type: 'reports',
        has_simulated_telemetry: Number(sensorStats?.simulated_sensors ?? 0) > 0,
        kpis: [
          {
            key: 'total_reports',
            value: Number(reportStats?.total_reports ?? 0),
            secondary_value: Number(reportStats?.resolved_reports ?? 0),
            fr_ref: 'FR4 · FR27',
          },
          {
            key: 'registered_users',
            value: Number(userStats?.active_users ?? 0),
            total: Number(userStats?.total_users ?? 0),
            fr_ref: 'FR3',
          },
          {
            key: 'iot_nodes_online',
            value: Number(sensorStats?.online_sensors ?? 0),
            total: Number(sensorStats?.total_sensors ?? 0),
            secondary_value: Number(sensorStats?.simulated_sensors ?? 0),
            fr_ref: 'FR11',
          },
          {
            key: 'audit_history_records',
            value: Number(historyStats?.total_history_records ?? 0),
            secondary_value: governanceCount,
            fr_ref: 'FR28',
          },
        ],
        items: rows.map((row) => mapReportItem(row, 'authority_review')),
      };
    }

    case 'iot_data_team': {
      const [sensorStats, readingStats, aiStats, sensorRows] = await Promise.all([
        db.get<{
          total_sensors: number;
          online_sensors: number;
          simulated_sensors: number;
        }>(
          `SELECT
             COUNT(*) AS total_sensors,
             COALESCE(SUM(CASE WHEN sensor_status = 'online' THEN 1 ELSE 0 END), 0) AS online_sensors,
             COALESCE(SUM(CASE WHEN source_type = 'simulated_iot' THEN 1 ELSE 0 END), 0) AS simulated_sensors
           FROM iot_sensors`
        ),
        db.get<{ total_readings: number }>(
          `SELECT COUNT(*) AS total_readings FROM incoming_sensor_data`
        ),
        db.get<{ total_analyses: number }>(
          `SELECT COUNT(*) AS total_analyses FROM ai_analysis_records`
        ),
        db.all<{
          sensor_id: string;
          sensor_type: SensorTypeValue;
          source_type: SensorSourceTypeValue;
          sensor_status: SensorStatusValue;
          area_name: string;
          latitude: number;
          longitude: number;
          last_reading_id: string | null;
          last_data_type: string | null;
          last_value: number | null;
          last_unit: string | null;
          last_received_at: string | null;
        }>(
          `SELECT
             s.sensor_id,
             s.sensor_type,
             s.source_type,
             s.sensor_status,
             l.area_name,
             l.latitude,
             l.longitude,
             d.reading_id AS last_reading_id,
             d.data_type AS last_data_type,
             d.value AS last_value,
             d.unit AS last_unit,
             d.received_at AS last_received_at
           FROM iot_sensors s
           JOIN location_data l ON l.location_id = s.location_id
           LEFT JOIN incoming_sensor_data d ON d.reading_id = (
             SELECT d2.reading_id
             FROM incoming_sensor_data d2
             WHERE d2.sensor_id = s.sensor_id
             ORDER BY d2.received_at DESC, d2.reading_id DESC
             LIMIT 1
           )
           ORDER BY s.sensor_status ASC, s.sensor_id ASC
           LIMIT 8`
        ),
      ]);

      return {
        role: actor.role,
        scope: 'iot_telemetry_registry',
        queue_type: 'sensors',
        has_simulated_telemetry: Number(sensorStats?.simulated_sensors ?? 0) > 0,
        kpis: [
          {
            key: 'registered_sensors',
            value: Number(sensorStats?.total_sensors ?? 0),
            secondary_value: Number(sensorStats?.simulated_sensors ?? 0),
            fr_ref: 'FR11',
          },
          {
            key: 'iot_nodes_online',
            value: Number(sensorStats?.online_sensors ?? 0),
            total: Number(sensorStats?.total_sensors ?? 0),
            fr_ref: 'FR11',
          },
          {
            key: 'ingested_readings',
            value: Number(readingStats?.total_readings ?? 0),
            fr_ref: 'FR12–FR13',
          },
          {
            key: 'ai_analyses',
            value: Number(aiStats?.total_analyses ?? 0),
            fr_ref: 'FR15–FR17',
          },
        ],
        items: sensorRows.map((row) => ({
          kind: 'sensor',
          sensor_id: row.sensor_id,
          sensor_type: row.sensor_type,
          source_type: row.source_type,
          sensor_status: row.sensor_status,
          is_simulated: row.source_type === 'simulated_iot',
          telemetry_origin: getTelemetryOrigin(row.source_type),
          area_name: row.area_name,
          latitude: Number(row.latitude),
          longitude: Number(row.longitude),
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
          target_page: 'iot_ingestion',
        })),
      };
    }
  }
}
