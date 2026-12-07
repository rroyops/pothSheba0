import type { CoordinateValidationResult, ValidationResult } from '../../shared/validation';
import type {
  AccountStatus,
  BilingualText,
  PriorityLevel,
  ReportStatus,
  SensorSourceType,
  SensorStatus,
  SeverityLevel,
  UserAccount,
  UserRole,
} from '../types/domain';

export interface ApiHealthResponse {
  status: 'ok' | 'degraded' | 'error';
  service: string;
  timestamp: string;
  database: {
    connected: boolean;
    foreignKeysEnabled: boolean;
    schemaVersion: number;
    expectedTableCount: number;
    existingTableCount: number;
    missingTables: string[];
  };
}

export interface ApiSchemaResponse {
  tableCount: number;
  tables: Array<{
    name: string;
    columns: Array<{ name: string; type: string; notnull: boolean; pk: boolean }>;
  }>;
}

export interface CategoryRecord {
  category_id: string;
  category_name: BilingualText;
  description: BilingualText;
}

export interface ReportSummary {
  report_id: string;
  title: string;
  description: string;
  category_id: string;
  category_name: BilingualText;
  current_status: ReportStatus;
  submitted_at: string;
  location: {
    location_id: string;
    latitude: number;
    longitude: number;
    address: string;
    area_name: string;
  };
  reporter: {
    user_id: string;
    full_name: string;
    role: UserRole;
  };
  evidence_count: number;
}

export interface SupportingEvidenceRecord {
  evidence_id: string;
  report_id: string;
  uploaded_by: string;
  file_type: string;
  uploaded_at: string;
}

export interface ReportHistoryRecord {
  history_id: string;
  report_id: string;
  changed_by: string;
  changed_by_name: string;
  changed_by_role: UserRole;
  previous_status: ReportStatus | null;
  new_status: ReportStatus;
  remarks: string;
  changed_at: string;
}

export interface ReportDetail extends ReportSummary {
  evidence: SupportingEvidenceRecord[];
  history: ReportHistoryRecord[];
}

export type TelemetryOrigin = 'SIMULATED' | 'PHYSICAL_IOT' | 'EXTERNAL_API';

export interface IoTSensorRecord {
  sensor_id: string;
  location_id: string;
  sensor_type: 'water_depth' | 'road_vibration' | 'traffic_density' | 'visibility';
  source_type: SensorSourceType;
  sensor_status: SensorStatus;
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

export interface SensorReadingRecord {
  reading_id: string;
  sensor_id: string;
  report_id: string | null;
  data_type: string;
  value: number;
  unit: string;
  received_at: string;
  sensor_type: 'water_depth' | 'road_vibration' | 'traffic_density' | 'visibility';
  source_type: SensorSourceType;
  is_simulated: boolean;
  telemetry_origin: TelemetryOrigin;
  area_name: string;
}

export type AnalysisSource = 'gemini_ai' | 'rule_based_fallback';

export interface AIReportCandidate {
  report_id: string;
  title: string;
  category_id: string;
  category_name: BilingualText;
  current_status: ReportStatus;
  area_name: string;
  latitude: number;
  longitude: number;
  submitted_at: string;
  evidence_count: number;
  latest_analysis: {
    analysis_id: string;
    severity_level: SeverityLevel;
    priority_score: number;
    priority_level: PriorityLevel;
    analysis_source: AnalysisSource;
    analyzed_at: string;
  } | null;
}

export interface AIAnalysisRecordDto {
  analysis_id: string;
  report_id: string;
  reading_id: string | null;
  detected_problem: string;
  reasoning: string;
  priority_factors: string[];
  severity_level: SeverityLevel;
  priority_score: number;
  priority_level: PriorityLevel;
  confidence_score: number;
  analysis_source: AnalysisSource;
  model_used: string;
  fallback_reason: string | null;
  sensor_context_label: string | null;
  analyzed_at: string;
  reused_existing?: boolean;
  report_summary: {
    title: string;
    category_id: string;
    category_name: BilingualText;
    current_status: ReportStatus;
    area_name: string;
  };
  reading_summary: {
    reading_id: string;
    sensor_id: string;
    data_type: string;
    value: number;
    unit: string;
    is_simulated: boolean;
    telemetry_origin: TelemetryOrigin;
  } | null;
}

export interface AIStatusResponse {
  geminiConfigured: boolean;
  model: string;
}

export type MonitoringThresholdLevel = 'normal' | 'elevated' | 'critical';

export interface SmartMapReport {
  report_id: string;
  title: string;
  description: string;
  category_id: string;
  category_name: BilingualText;
  current_status: ReportStatus;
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
    severity_level: SeverityLevel;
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

export interface SmartMapResponse {
  categories: CategoryRecord[];
  availableAreas: string[];
  affectedAreas: AffectedAreaSummaryDto[];
  mappedReports: SmartMapReport[];
  unmappedReports: SmartMapReport[];
  summary: {
    totalMatched: number;
    mappedCount: number;
    unmappedCount: number;
    bySeverity: Record<SeverityLevel | 'unclassified', number>;
    byStatus: Record<ReportStatus, number>;
  };
}

export interface MonitoringSensor {
  sensor_id: string;
  sensor_type: 'water_depth' | 'road_vibration' | 'traffic_density' | 'visibility';
  source_type: SensorSourceType;
  sensor_status: SensorStatus;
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

export interface MonitoringReading {
  reading_id: string;
  sensor_id: string;
  report_id: string | null;
  sensor_type: 'water_depth' | 'road_vibration' | 'traffic_density' | 'visibility';
  source_type: SensorSourceType;
  is_simulated: boolean;
  telemetry_origin: TelemetryOrigin;
  area_name: string;
  data_type: string;
  value: number;
  unit: string;
  received_at: string;
  threshold_level: MonitoringThresholdLevel;
}

export interface WaterloggingMonitorResponse {
  reports: SmartMapReport[];
  sensors: MonitoringSensor[];
  readings: MonitoringReading[];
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

export interface HazardReportRecord extends SmartMapReport {
  hazard_origin_label: 'reported_hazard_category' | 'inferred_high_severity_ai';
  is_inferred: boolean;
}

export interface HazardMonitorResponse {
  categories: CategoryRecord[];
  reports: HazardReportRecord[];
  sensors: MonitoringSensor[];
  readings: MonitoringReading[];
  thresholds: {
    road_vibration: { elevated: number; critical: number; unit: string };
    traffic_density: { elevated: number; critical: number; unit: string };
    visibility: { elevated: number; critical: number; unit: string };
  };
  summary: {
    totalReports: number;
    criticalOrHighCount: number;
    elevatedSensorCount: number;
    simulatedSensorCount: number;
  };
}

export type AlertTypeValue =
  | 'new_issue'
  | 'high_priority'
  | 'waterlogging_warning'
  | 'hazard_zone';

export type WorkflowEventValue =
  | 'assignment_created'
  | 'maintenance_progress'
  | 'completion_requested'
  | 'report_resolved'
  | 'rework_requested'
  | 'authority_status_update';

export interface AlertRecordDto {
  alert_id: string;
  report_id: string;
  user_id: string;
  alert_type: AlertTypeValue;
  message: string;
  area_name: string;
  severity_level: SeverityLevel | null;
  priority_score: number | null;
  is_simulated: boolean;
  sensor_id: string | null;
  sensor_metric: string | null;
  workflow_event: WorkflowEventValue | null;
  is_read: boolean;
  sent_at: string;
  report: {
    report_id: string;
    title: string;
    category_id: string;
    category_name: BilingualText;
    current_status: ReportStatus;
    area_name: string;
    latitude: number;
    longitude: number;
  };
}

export type AssignmentStatusValue = 'pending' | 'accepted' | 'in_progress' | 'completed';
export type MaintenanceUpdateTypeValue = 'inspection' | 'progress' | 'resolution';
export type ResolutionDecisionValue = 'approve_resolved' | 'return_to_in_progress';

export interface MaintenanceTeamMemberDto {
  user_id: string;
  full_name: string;
  role: UserRole;
  account_status: AccountStatus;
  active_assignment_count: number;
  completed_assignment_count: number;
}

export interface MaintenanceUpdateDto {
  update_id: string;
  assignment_id: string;
  updated_by: string;
  updated_by_name: string;
  updated_by_role: UserRole;
  update_type: MaintenanceUpdateTypeValue;
  remarks: string;
  updated_at: string;
}

export interface MaintenanceAssignmentDto {
  assignment_id: string;
  report_id: string;
  assigned_to: string;
  assigned_to_name: string;
  assigned_by: string;
  assigned_by_name: string;
  assignment_status: AssignmentStatusValue;
  assigned_at: string;
  due_date: string;
  updates: MaintenanceUpdateDto[];
}

export interface AuthorityReviewSummaryDto {
  report_id: string;
  title: string;
  description: string;
  category_id: string;
  category_name: BilingualText;
  current_status: ReportStatus;
  submitted_at: string;
  location: {
    location_id: string;
    latitude: number;
    longitude: number;
    address: string;
    area_name: string;
  };
  reporter: {
    full_name: string;
    role: UserRole;
  };
  evidence_count: number;
  latest_analysis: {
    analysis_id: string;
    severity_level: SeverityLevel;
    priority_score: number;
    priority_level: PriorityLevel;
    analysis_source: AnalysisSource;
    analyzed_at: string;
  } | null;
  latest_assignment: {
    assignment_id: string;
    assigned_to: string;
    assigned_to_name: string;
    assignment_status: AssignmentStatusValue;
    assigned_at: string;
    due_date: string;
  } | null;
  needs_resolution_verification: boolean;
}

export interface AuthorityReviewDetailDto extends AuthorityReviewSummaryDto {
  evidence: SupportingEvidenceRecord[];
  analyses: AIAnalysisRecordDto[];
  assignments: MaintenanceAssignmentDto[];
  history: ReportHistoryRecord[];
}

export interface MaintenanceQueueItemDto {
  assignment_id: string;
  report_id: string;
  assigned_to: string;
  assigned_to_name: string;
  assigned_by: string;
  assigned_by_name: string;
  assignment_status: AssignmentStatusValue;
  assigned_at: string;
  due_date: string;
  report: {
    report_id: string;
    title: string;
    description: string;
    category_id: string;
    category_name: BilingualText;
    current_status: ReportStatus;
    submitted_at: string;
    location: {
      location_id: string;
      latitude: number;
      longitude: number;
      address: string;
      area_name: string;
    };
    reporter: {
      full_name: string;
      role: UserRole;
    };
    evidence: SupportingEvidenceRecord[];
    latest_analysis: {
      analysis_id: string;
      severity_level: SeverityLevel;
      priority_score: number;
      priority_level: PriorityLevel;
      analyzed_at: string;
    } | null;
  };
  updates: MaintenanceUpdateDto[];
  history: ReportHistoryRecord[];
}

export type TrendGranularity = 'daily' | 'weekly' | 'monthly';

export type RoleChartScope =
  | 'citizen_own_analytics'
  | 'municipal_operations'
  | 'maintenance_own_performance'
  | 'traffic_hazard_analytics'
  | 'iot_telemetry_only'
  | 'admin_system_overview';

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
    sensor_type: 'water_depth' | 'road_vibration' | 'traffic_density' | 'visibility';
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
  categories: CategoryRecord[];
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
  by_status: Record<ReportStatus, number>;
  by_category: Array<{
    category_id: string;
    category_name: BilingualText;
    count: number;
    resolved_count: number;
  }>;
  by_severity: Record<SeverityLevel | 'unclassified', number>;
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
  current_report_status: ReportStatus;
  changed_by: string;
  changed_by_name: string;
  changed_by_role: UserRole;
  previous_status: ReportStatus | null;
  new_status: ReportStatus;
  remarks: string;
  changed_at: string;
}

export type GovernanceActionType =
  | 'ADMIN_BOOTSTRAPPED'
  | 'USER_CREATED'
  | 'USER_ROLE_CHANGED'
  | 'USER_STATUS_CHANGED'
  | 'USER_UPDATED'
  | 'REPORT_DETAILS_UPDATED'
  | 'MAINTENANCE_ASSIGNED'
  | 'MAINTENANCE_UPDATED'
  | 'MAINTENANCE_RESOLUTION_VERIFIED'
  | 'SENSOR_REGISTERED'
  | 'SENSOR_STATUS_UPDATED'
  | 'SIMULATED_SENSORS_SEEDED';

export interface GovernanceAuditEntryDto {
  audit_id: string;
  timestamp: string;
  actor_id: string;
  actor_name: string;
  actor_role: UserRole | 'system';
  action_type: GovernanceActionType;
  target_entity_type:
    | 'user_account'
    | 'problem_report'
    | 'maintenance_assignment'
    | 'iot_sensor';
  target_entity_id: string;
  summary: string;
  correlation_id: string | null;
}

export interface AdminUsersDirectoryResponseDto {
  users: UserAccount[];
  total: number;
  summary: {
    total_users: number;
    active_users: number;
    pending_users: number;
    suspended_users: number;
  };
  pagination: {
    page: number;
    page_size: number;
    total_pages: number;
  };
}

export interface AdminAuditHistoryResponseDto {
  entries: AdminAuditHistoryEntryDto[];
  governance_entries: GovernanceAuditEntryDto[];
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
  current_status: ReportStatus;
  submitted_at: string;
  area_name: string;
  latitude: number;
  longitude: number;
  severity_level: SeverityLevel | null;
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
  report_status: ReportStatus;
  assigned_at: string;
  due_date: string;
  area_name: string;
  latitude: number;
  longitude: number;
  severity_level: SeverityLevel | null;
  priority_score: number | null;
  priority_level: PriorityLevel | null;
  target_page: 'maintenance_queue';
}

export interface DashboardSensorItemDto {
  kind: 'sensor';
  sensor_id: string;
  sensor_type: 'water_depth' | 'road_vibration' | 'traffic_density' | 'visibility';
  source_type: SensorSourceType;
  sensor_status: SensorStatus;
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
  role: UserRole;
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

export interface ApiErrorPayload {
  error?: string;
  code?: string;
  issues?: Array<{ field: string; code: string; message: string }>;
}

export class ApiClientError extends Error {
  status: number;
  code?: string;
  issues?: Array<{ field: string; code: string; message: string }>;

  constructor(status: number, payload: ApiErrorPayload | null) {
    super(payload?.error || `API request failed (${status})`);
    this.status = status;
    this.code = payload?.code;
    this.issues = payload?.issues;
  }
}

export function normalizeApiBaseUrl(raw?: string | null): string {
  const trimmed = (raw ?? '').trim().replace(/\/+$/, '');
  if (!trimmed || trimmed === 'MY_API_URL') {
    return '';
  }
  const withoutApiSuffix = trimmed.replace(/\/api$/i, '');
  try {
    const parsed = new URL(withoutApiSuffix);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.origin + (parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, ''));
  } catch {
    return '';
  }
}

export function resolveApiUrl(endpointPath: string, overrideBaseUrl?: string): string {
  const normalizedPath = endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`;
  const rawBase =
    overrideBaseUrl !== undefined
      ? overrideBaseUrl
      : (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL;
  const baseUrl = normalizeApiBaseUrl(rawBase);
  return baseUrl ? `${baseUrl}${normalizedPath}` : normalizedPath;
}

async function parseApiResponse<T>(response: Response): Promise<T> {
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    throw new ApiClientError(response.status, (data as ApiErrorPayload | null) ?? null);
  }
  return data as T;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(resolveApiUrl(url), {
    credentials: 'include',
    cache: 'no-store',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'PothSheba-SPA',
      ...(init?.headers ?? {}),
    },
  });
  return parseApiResponse<T>(response);
}

async function requestFormData<T>(url: string, formData: FormData): Promise<T> {
  const response = await fetch(resolveApiUrl(url), {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'X-Requested-With': 'PothSheba-SPA',
    },
    body: formData,
  });
  return parseApiResponse<T>(response);
}

export const apiClient = {
  getHealth(): Promise<ApiHealthResponse> {
    return requestJson<ApiHealthResponse>('/api/health');
  },
  getSchema(): Promise<ApiSchemaResponse> {
    return requestJson<ApiSchemaResponse>('/api/foundation/schema');
  },
  validateCoordinates(
    latitude: number,
    longitude: number,
    requireBangladeshBounds = false
  ): Promise<CoordinateValidationResult> {
    return requestJson<CoordinateValidationResult>('/api/foundation/validate/coordinates', {
      method: 'POST',
      body: JSON.stringify({ latitude, longitude, requireBangladeshBounds }),
    });
  },
  validateReport(payload: Record<string, unknown>): Promise<ValidationResult> {
    return requestJson<ValidationResult>('/api/foundation/validate/report', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getBootstrapStatus(): Promise<{ needsAdminBootstrap: boolean }> {
    return requestJson<{ needsAdminBootstrap: boolean }>('/api/auth/bootstrap-status');
  },
  bootstrapAdmin(payload: {
    full_name: string;
    email: string;
    phone: string;
    password: string;
  }): Promise<{ user: UserAccount }> {
    return requestJson<{ user: UserAccount }>('/api/auth/bootstrap-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  signUp(payload: {
    full_name: string;
    email: string;
    phone: string;
    password: string;
  }): Promise<{ user: UserAccount }> {
    return requestJson<{ user: UserAccount }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  login(payload: { email: string; password: string }): Promise<{ user: UserAccount }> {
    return requestJson<{ user: UserAccount }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  logout(): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
  getSession(): Promise<{ authenticated: boolean; user: UserAccount | null }> {
    return requestJson<{ authenticated: boolean; user: UserAccount | null }>('/api/auth/session');
  },
  getMe(): Promise<{ user: UserAccount }> {
    return requestJson<{ user: UserAccount }>('/api/auth/me');
  },
  listAdminUsers(filters?: {
    q?: string;
    role?: string;
    account_status?: string;
    sort?: string;
    page?: number;
    page_size?: number;
  }): Promise<AdminUsersDirectoryResponseDto> {
    const params = new URLSearchParams();
    if (filters?.q?.trim()) params.set('q', filters.q.trim());
    if (filters?.role && filters.role !== 'all') params.set('role', filters.role);
    if (filters?.account_status && filters.account_status !== 'all') {
      params.set('account_status', filters.account_status);
    }
    if (filters?.sort) params.set('sort', filters.sort);
    if (filters?.page) params.set('page', String(filters.page));
    if (filters?.page_size) params.set('page_size', String(filters.page_size));
    const qs = params.toString();
    return requestJson<AdminUsersDirectoryResponseDto>(`/api/admin/users${qs ? `?${qs}` : ''}`);
  },
  createAdminUser(payload: {
    full_name: string;
    email: string;
    phone: string;
    password: string;
    role: UserRole;
    account_status: AccountStatus;
  }): Promise<{ user: UserAccount }> {
    return requestJson<{ user: UserAccount }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateAdminUser(
    userId: string,
    patch: { role?: UserRole; account_status?: AccountStatus }
  ): Promise<{ user: UserAccount }> {
    return requestJson<{ user: UserAccount }>(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },
  checkRbacScope(scopeSlug: string): Promise<{ authorized: boolean; scope: string; user: UserAccount }> {
    return requestJson<{ authorized: boolean; scope: string; user: UserAccount }>(
      `/api/rbac/${encodeURIComponent(scopeSlug)}`
    );
  },
  listCategories(): Promise<{ categories: CategoryRecord[] }> {
    return requestJson<{ categories: CategoryRecord[] }>('/api/categories');
  },
  createReport(payload: {
    title: string;
    description: string;
    category_id: string;
    latitude: number;
    longitude: number;
    address: string;
    area_name: string;
    files: File[];
  }): Promise<{ report: ReportDetail }> {
    const formData = new FormData();
    formData.append('title', payload.title);
    formData.append('description', payload.description);
    formData.append('category_id', payload.category_id);
    formData.append('latitude', String(payload.latitude));
    formData.append('longitude', String(payload.longitude));
    formData.append('address', payload.address);
    formData.append('area_name', payload.area_name);
    for (const file of payload.files) {
      formData.append('evidence', file);
    }
    return requestFormData<{ report: ReportDetail }>('/api/reports', formData);
  },
  listReports(q?: string): Promise<{ reports: ReportSummary[] }> {
    const suffix = q && q.trim().length > 0 ? `?q=${encodeURIComponent(q.trim())}` : '';
    return requestJson<{ reports: ReportSummary[] }>(`/api/reports${suffix}`);
  },
  getReportById(reportId: string): Promise<{ report: ReportDetail }> {
    return requestJson<{ report: ReportDetail }>(`/api/reports/${encodeURIComponent(reportId.trim())}`);
  },
  attachReportEvidence(
    reportId: string,
    files: File[]
  ): Promise<{ evidence: SupportingEvidenceRecord[] }> {
    const formData = new FormData();
    for (const file of files) {
      formData.append('evidence', file);
    }
    return requestFormData<{ evidence: SupportingEvidenceRecord[] }>(
      `/api/reports/${encodeURIComponent(reportId.trim())}/evidence`,
      formData
    );
  },
  updateReportStatus(
    reportId: string,
    status: ReportStatus,
    remarks: string
  ): Promise<{ report: ReportDetail }> {
    return requestJson<{ report: ReportDetail }>(
      `/api/reports/${encodeURIComponent(reportId.trim())}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status, remarks }),
      }
    );
  },
  getEvidenceUrl(reportId: string, evidenceId: string): string {
    return resolveApiUrl(
      `/api/reports/${encodeURIComponent(reportId)}/evidence/${encodeURIComponent(evidenceId)}`
    );
  },
  listIoTSensors(): Promise<{ sensors: IoTSensorRecord[] }> {
    return requestJson<{ sensors: IoTSensorRecord[] }>('/api/iot/sensors');
  },
  registerIoTSensor(payload: {
    sensor_id: string;
    sensor_type: IoTSensorRecord['sensor_type'];
    source_type: SensorSourceType;
    sensor_status: SensorStatus;
    latitude: number;
    longitude: number;
    address: string;
    area_name: string;
  }): Promise<{ sensor: IoTSensorRecord }> {
    return requestJson<{ sensor: IoTSensorRecord }>('/api/iot/sensors', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateIoTSensorStatus(
    sensorId: string,
    sensor_status: SensorStatus
  ): Promise<{ sensor: IoTSensorRecord }> {
    return requestJson<{ sensor: IoTSensorRecord }>(
      `/api/iot/sensors/${encodeURIComponent(sensorId.trim())}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ sensor_status }),
      }
    );
  },
  seedSimulatedIoTSensors(): Promise<{ createdCount: number; sensors: IoTSensorRecord[] }> {
    return requestJson<{ createdCount: number; sensors: IoTSensorRecord[] }>(
      '/api/iot/sensors/seed-simulated',
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    );
  },
  listIoTReadings(options?: {
    sensor_id?: string;
    limit?: number;
  }): Promise<{ readings: SensorReadingRecord[] }> {
    const params = new URLSearchParams();
    if (options?.sensor_id) params.set('sensor_id', options.sensor_id);
    if (options?.limit) params.set('limit', String(options.limit));
    const qs = params.toString();
    return requestJson<{ readings: SensorReadingRecord[] }>(`/api/iot/readings${qs ? `?${qs}` : ''}`);
  },
  ingestIoTReading(payload: {
    sensor_id: string;
    report_id?: string | null;
    reading_id?: string;
    source_type?: SensorSourceType;
    data_type: string;
    value: number;
    unit: string;
  }): Promise<{ reading: SensorReadingRecord }> {
    return requestJson<{ reading: SensorReadingRecord }>('/api/iot/ingest', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  simulateIoTTelemetry(payload?: {
    sensor_id?: string;
    report_id?: string | null;
  }): Promise<{
    simulated: boolean;
    telemetry_origin: TelemetryOrigin;
    readings: SensorReadingRecord[];
  }> {
    return requestJson<{
      simulated: boolean;
      telemetry_origin: TelemetryOrigin;
      readings: SensorReadingRecord[];
    }>('/api/iot/simulate', {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    });
  },
  getAIStatus(): Promise<AIStatusResponse> {
    return requestJson<AIStatusResponse>('/api/ai/status');
  },
  listAIReportCandidates(): Promise<{ reports: AIReportCandidate[] }> {
    return requestJson<{ reports: AIReportCandidate[] }>('/api/ai/report-candidates');
  },
  listAIAnalyses(reportId?: string): Promise<{ analyses: AIAnalysisRecordDto[] }> {
    const suffix = reportId ? `?report_id=${encodeURIComponent(reportId)}` : '';
    return requestJson<{ analyses: AIAnalysisRecordDto[] }>(`/api/ai/analyses${suffix}`);
  },
  analyzeReport(payload: {
    report_id: string;
    reading_id?: string | null;
    force?: boolean;
  }): Promise<{ analysis: AIAnalysisRecordDto }> {
    return requestJson<{ analysis: AIAnalysisRecordDto }>('/api/ai/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getSmartMapReports(filters?: {
    category_id?: string;
    severity?: string;
    status?: string;
    area?: string;
    date_from?: string;
    date_to?: string;
    q?: string;
  }): Promise<SmartMapResponse> {
    const params = new URLSearchParams();
    if (filters?.category_id && filters.category_id !== 'all') {
      params.set('category_id', filters.category_id);
    }
    if (filters?.severity && filters.severity !== 'all') {
      params.set('severity', filters.severity);
    }
    if (filters?.status && filters.status !== 'all') {
      params.set('status', filters.status);
    }
    if (filters?.area && filters.area !== 'all') {
      params.set('area', filters.area);
    }
    if (filters?.date_from) params.set('date_from', filters.date_from);
    if (filters?.date_to) params.set('date_to', filters.date_to);
    if (filters?.q?.trim()) params.set('q', filters.q.trim());
    const qs = params.toString();
    return requestJson<SmartMapResponse>(`/api/map/reports${qs ? `?${qs}` : ''}`);
  },
  getWaterloggingMonitor(filters?: {
    severity?: string;
    status?: string;
    q?: string;
  }): Promise<WaterloggingMonitorResponse> {
    const params = new URLSearchParams();
    if (filters?.severity && filters.severity !== 'all') params.set('severity', filters.severity);
    if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
    if (filters?.q?.trim()) params.set('q', filters.q.trim());
    const qs = params.toString();
    return requestJson<WaterloggingMonitorResponse>(
      `/api/monitoring/waterlogging${qs ? `?${qs}` : ''}`
    );
  },
  getHazardMonitor(filters?: {
    category_id?: string;
    severity?: string;
    q?: string;
  }): Promise<HazardMonitorResponse> {
    const params = new URLSearchParams();
    if (filters?.category_id && filters.category_id !== 'all') {
      params.set('category_id', filters.category_id);
    }
    if (filters?.severity && filters.severity !== 'all') params.set('severity', filters.severity);
    if (filters?.q?.trim()) params.set('q', filters.q.trim());
    const qs = params.toString();
    return requestJson<HazardMonitorResponse>(`/api/monitoring/hazards${qs ? `?${qs}` : ''}`);
  },
  listAlerts(options?: {
    unread_only?: boolean;
    alert_type?: string;
    limit?: number;
  }): Promise<{
    alerts: AlertRecordDto[];
    unreadCount: number;
    isAlertRecipientRole: boolean;
  }> {
    const params = new URLSearchParams();
    if (options?.unread_only) params.set('unread_only', 'true');
    if (options?.alert_type && options.alert_type !== 'all') {
      params.set('alert_type', options.alert_type);
    }
    if (options?.limit) params.set('limit', String(options.limit));
    const qs = params.toString();
    return requestJson<{
      alerts: AlertRecordDto[];
      unreadCount: number;
      isAlertRecipientRole: boolean;
    }>(`/api/alerts${qs ? `?${qs}` : ''}`);
  },
  markAlertRead(
    alertId: string,
    isRead = true
  ): Promise<{ alert: AlertRecordDto; unreadCount: number }> {
    return requestJson<{ alert: AlertRecordDto; unreadCount: number }>(
      `/api/alerts/${encodeURIComponent(alertId)}/read`,
      {
        method: 'PATCH',
        body: JSON.stringify({ is_read: isRead }),
      }
    );
  },
  markAllAlertsRead(): Promise<{ updatedCount: number; unreadCount: number }> {
    return requestJson<{ updatedCount: number; unreadCount: number }>('/api/alerts/read-all', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
  evaluateReportAlerts(reportId: string): Promise<{ createdCount: number; unreadCount: number }> {
    return requestJson<{ createdCount: number; unreadCount: number }>('/api/alerts/evaluate', {
      method: 'POST',
      body: JSON.stringify({ report_id: reportId }),
    });
  },
  listAuthorityReports(filters?: {
    status?: string;
    category_id?: string;
    q?: string;
  }): Promise<{ reports: AuthorityReviewSummaryDto[] }> {
    const params = new URLSearchParams();
    if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
    if (filters?.category_id && filters.category_id !== 'all') {
      params.set('category_id', filters.category_id);
    }
    if (filters?.q?.trim()) params.set('q', filters.q.trim());
    const qs = params.toString();
    return requestJson<{ reports: AuthorityReviewSummaryDto[] }>(
      `/api/authority/reports${qs ? `?${qs}` : ''}`
    );
  },
  getAuthorityReportDetail(reportId: string): Promise<{ detail: AuthorityReviewDetailDto }> {
    return requestJson<{ detail: AuthorityReviewDetailDto }>(
      `/api/authority/reports/${encodeURIComponent(reportId.trim())}`
    );
  },
  updateAuthorityReportDetails(
    reportId: string,
    payload: {
      title?: string;
      description?: string;
      category_id?: string;
      address?: string;
      area_name?: string;
      remarks: string;
    }
  ): Promise<{ detail: AuthorityReviewDetailDto }> {
    return requestJson<{ detail: AuthorityReviewDetailDto }>(
      `/api/authority/reports/${encodeURIComponent(reportId.trim())}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },
  updateAuthorityReportStatus(
    reportId: string,
    status: ReportStatus,
    remarks: string
  ): Promise<{ detail: AuthorityReviewDetailDto }> {
    return requestJson<{ detail: AuthorityReviewDetailDto }>(
      `/api/authority/reports/${encodeURIComponent(reportId.trim())}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status, remarks }),
      }
    );
  },
  verifyAuthorityResolution(
    reportId: string,
    decision: ResolutionDecisionValue,
    remarks: string
  ): Promise<{ detail: AuthorityReviewDetailDto }> {
    return requestJson<{ detail: AuthorityReviewDetailDto }>(
      `/api/authority/reports/${encodeURIComponent(reportId.trim())}/verify-resolution`,
      {
        method: 'POST',
        body: JSON.stringify({ decision, remarks }),
      }
    );
  },
  listMaintenanceTeams(): Promise<{ teams: MaintenanceTeamMemberDto[] }> {
    return requestJson<{ teams: MaintenanceTeamMemberDto[] }>('/api/maintenance/teams');
  },
  listMaintenanceAssignments(filters?: {
    assignment_status?: string;
  }): Promise<{ assignments: MaintenanceQueueItemDto[] }> {
    const params = new URLSearchParams();
    if (filters?.assignment_status && filters.assignment_status !== 'all') {
      params.set('assignment_status', filters.assignment_status);
    }
    const qs = params.toString();
    return requestJson<{ assignments: MaintenanceQueueItemDto[] }>(
      `/api/maintenance/assignments${qs ? `?${qs}` : ''}`
    );
  },
  createMaintenanceAssignment(payload: {
    report_id: string;
    assigned_to: string;
    due_date: string;
    remarks?: string;
  }): Promise<{ assignment: MaintenanceAssignmentDto }> {
    return requestJson<{ assignment: MaintenanceAssignmentDto }>('/api/maintenance/assignments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  submitMaintenanceUpdate(
    assignmentId: string,
    payload: {
      update_type: MaintenanceUpdateTypeValue;
      remarks: string;
    }
  ): Promise<{ assignment: MaintenanceQueueItemDto }> {
    return requestJson<{ assignment: MaintenanceQueueItemDto }>(
      `/api/maintenance/assignments/${encodeURIComponent(assignmentId.trim())}/updates`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },
  getAnalytics(filters?: {
    date_from?: string;
    date_to?: string;
    category_id?: string;
    status?: string;
    area?: string;
    granularity?: TrendGranularity;
  }): Promise<{ analytics: AnalyticsSummaryDto }> {
    const params = new URLSearchParams();
    if (filters?.date_from) params.set('date_from', filters.date_from);
    if (filters?.date_to) params.set('date_to', filters.date_to);
    if (filters?.category_id && filters.category_id !== 'all') {
      params.set('category_id', filters.category_id);
    }
    if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
    if (filters?.area && filters.area !== 'all') params.set('area', filters.area);
    if (filters?.granularity) params.set('granularity', filters.granularity);
    const qs = params.toString();
    return requestJson<{ analytics: AnalyticsSummaryDto }>(`/api/analytics${qs ? `?${qs}` : ''}`);
  },
  listAdminAuditHistory(filters?: {
    report_id?: string;
    status?: string;
    role?: string;
    source?: string;
    action_type?: string;
    q?: string;
    limit?: number;
  }): Promise<AdminAuditHistoryResponseDto> {
    const params = new URLSearchParams();
    if (filters?.report_id?.trim()) params.set('report_id', filters.report_id.trim());
    if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
    if (filters?.role && filters.role !== 'all') params.set('role', filters.role);
    if (filters?.source && filters.source !== 'all') params.set('source', filters.source);
    if (filters?.action_type && filters.action_type !== 'all') {
      params.set('action_type', filters.action_type);
    }
    if (filters?.q?.trim()) params.set('q', filters.q.trim());
    if (filters?.limit) params.set('limit', String(filters.limit));
    const qs = params.toString();
    return requestJson<AdminAuditHistoryResponseDto>(`/api/admin/audit-history${qs ? `?${qs}` : ''}`);
  },
  getDashboardOverview(): Promise<{ overview: DashboardOverviewDto }> {
    return requestJson<{ overview: DashboardOverviewDto }>('/api/dashboard/overview');
  },
  getDashboardCharts(filters?: {
    date_from?: string;
    date_to?: string;
    category_id?: string;
    status?: string;
    area?: string;
    granularity?: TrendGranularity;
  }): Promise<{ charts: AnalyticsSummaryDto }> {
    const params = new URLSearchParams();
    if (filters?.date_from) params.set('date_from', filters.date_from);
    if (filters?.date_to) params.set('date_to', filters.date_to);
    if (filters?.category_id && filters.category_id !== 'all') {
      params.set('category_id', filters.category_id);
    }
    if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
    if (filters?.area && filters.area !== 'all') params.set('area', filters.area);
    if (filters?.granularity) params.set('granularity', filters.granularity);
    const qs = params.toString();
    return requestJson<{ charts: AnalyticsSummaryDto }>(
      `/api/dashboard/charts${qs ? `?${qs}` : ''}`
    );
  },
};
