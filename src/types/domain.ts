export type LanguageCode = 'bn' | 'en';

export type UserRole =
  | 'citizen'
  | 'municipal_authority'
  | 'maintenance_team'
  | 'traffic_safety'
  | 'administrator'
  | 'iot_data_team';

export type AccountStatus = 'active' | 'pending' | 'suspended';

export type ReportStatus =
  | 'submitted'
  | 'validated'
  | 'under_review'
  | 'assigned'
  | 'in_progress'
  | 'resolved'
  | 'rejected';

export type SeverityLevel = 'low' | 'medium' | 'high' | 'critical';

export type PriorityLevel = 'p4_low' | 'p3_normal' | 'p2_high' | 'p1_urgent';

export type SensorSourceType = 'physical_iot' | 'simulated_iot' | 'external_api';

export type SensorStatus = 'online' | 'intermittent' | 'offline';

export type NavPageId =
  | 'overview'
  | 'smart_map'
  | 'report_issue'
  | 'track_reports'
  | 'authority_review'
  | 'maintenance_queue'
  | 'waterlogging_hazards'
  | 'iot_ingestion'
  | 'analytics'
  | 'admin_governance'
  | 'auth_portal';

export type NavSectionId = 'core' | 'monitoring' | 'operations' | 'foundation';

export interface BilingualText {
  bn: string;
  en: string;
}

// 12 ERD Entities from SRS Section 8 & 9.1
export interface UserAccount {
  user_id: string;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  account_status: AccountStatus;
  created_at: string;
}

export interface Category {
  category_id: string;
  category_name: BilingualText;
  description: BilingualText;
}

export interface LocationData {
  location_id: string;
  latitude: number;
  longitude: number;
  address: BilingualText;
  area_name: BilingualText;
}

export interface ProblemReport {
  report_id: string;
  user_id: string;
  category_id: string;
  location_id: string;
  title: BilingualText;
  description: BilingualText;
  current_status: ReportStatus;
  submitted_at: string;
}

export interface SupportingEvidence {
  evidence_id: string;
  report_id: string;
  uploaded_by: string;
  file_path: string;
  file_type: string;
  uploaded_at: string;
}

export interface IoTSensor {
  sensor_id: string;
  location_id: string;
  sensor_type: 'water_depth' | 'road_vibration' | 'traffic_density' | 'visibility';
  source_type: SensorSourceType;
  sensor_status: SensorStatus;
}

export interface IncomingSensorData {
  reading_id: string;
  sensor_id: string;
  report_id: string | null;
  data_type: string;
  value: number;
  unit: string;
  received_at: string;
}

export interface AIAnalysisRecord {
  analysis_id: string;
  report_id: string;
  reading_id: string | null;
  detected_problem: BilingualText;
  severity_level: SeverityLevel;
  priority_score: number;
  confidence_score: number;
  analyzed_at: string;
}

export interface AlertRecord {
  alert_id: string;
  report_id: string;
  user_id: string;
  alert_type: 'new_issue' | 'high_priority' | 'waterlogging_warning' | 'hazard_zone';
  message: BilingualText;
  is_read: boolean;
  sent_at: string;
}

export interface MaintenanceAssignment {
  assignment_id: string;
  report_id: string;
  assigned_to: string;
  assigned_by: string;
  assignment_status: 'pending' | 'accepted' | 'in_progress' | 'completed';
  assigned_at: string;
  due_date: string;
}

export interface MaintenanceUpdate {
  update_id: string;
  assignment_id: string;
  updated_by: string;
  update_type: 'inspection' | 'progress' | 'resolution';
  remarks: BilingualText;
  updated_at: string;
}

export interface ReportHistory {
  history_id: string;
  report_id: string;
  changed_by: string;
  previous_status: ReportStatus | null;
  new_status: ReportStatus;
  remarks: BilingualText;
  changed_at: string;
}

// SRS Traceability & Shell Configuration Types
export interface NavItemConfig {
  id: NavPageId;
  section: NavSectionId;
  label: BilingualText;
  description: BilingualText;
  allowedRoles: UserRole[];
  relatedFRs: string[];
  phaseLabel: BilingualText;
}

export type SrsImplementationStatus =
  | 'implemented'
  | 'partially_implemented'
  | 'planned'
  | 'not_verified';

export interface SrsRequirement {
  id: string;
  title: BilingualText;
  description: BilingualText;
  stakeholders: UserRole[];
  targetPage: NavPageId;
  moduleGroup: 'auth' | 'reporting' | 'iot_ai' | 'mapping_alerts' | 'maintenance_analytics';
  foundationStatus: SrsImplementationStatus;
  moduleAndEndpoints: string;
  dbEntities: string[];
  testEvidence: string;
  implementationNotes: BilingualText;
}

export interface RoleDefinition {
  id: UserRole;
  name: BilingualText;
  shortName: BilingualText;
  responsibilities: BilingualText;
  defaultPage: NavPageId;
  keyFRs: string[];
}

export interface ErdEntityBlueprint {
  name: string;
  tableName: string;
  primaryKey: string;
  foreignKeys: string[];
  fields: string[];
  srsSource: string;
  usedByFRs: string[];
  purpose: BilingualText;
}
