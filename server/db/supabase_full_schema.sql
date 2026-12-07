-- ============================================================================
-- PothSheba Complete PostgreSQL Migration Script (Supabase Compatible)
-- Preserves all 12 core entities, constraints, indexes, seed categories,
-- normalized phone uniqueness, and serverless operational security tables.
-- Safe and idempotent for a fresh Supabase project (no DROP / DELETE).
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 0. Migration Version Tracking
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

-- ----------------------------------------------------------------------------
-- 1. Core Relational Schema (12 Entities)
-- ----------------------------------------------------------------------------

-- 1. UserAccount
CREATE TABLE IF NOT EXISTS user_accounts (
  user_id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (
    role IN (
      'citizen',
      'municipal_authority',
      'maintenance_team',
      'traffic_safety',
      'administrator',
      'iot_data_team'
    )
  ),
  account_status TEXT NOT NULL DEFAULT 'active' CHECK (
    account_status IN ('active', 'pending', 'suspended')
  ),
  created_at TEXT NOT NULL
);

-- 2. Category
CREATE TABLE IF NOT EXISTS categories (
  category_id TEXT PRIMARY KEY,
  category_name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL
);

-- 3. LocationData
CREATE TABLE IF NOT EXISTS location_data (
  location_id TEXT PRIMARY KEY,
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude >= -90 AND latitude <= 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude >= -180 AND longitude <= 180),
  address TEXT NOT NULL,
  area_name TEXT NOT NULL
);

-- 4. ProblemReport (Severity and priority belong strictly to ai_analysis_records)
CREATE TABLE IF NOT EXISTS problem_reports (
  report_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  category_id TEXT NOT NULL,
  location_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  current_status TEXT NOT NULL DEFAULT 'submitted' CHECK (
    current_status IN (
      'submitted',
      'validated',
      'under_review',
      'assigned',
      'in_progress',
      'resolved',
      'rejected'
    )
  ),
  submitted_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES user_accounts(user_id) ON DELETE RESTRICT,
  FOREIGN KEY (category_id) REFERENCES categories(category_id) ON DELETE RESTRICT,
  FOREIGN KEY (location_id) REFERENCES location_data(location_id) ON DELETE RESTRICT
);

-- 5. SupportingEvidence
CREATE TABLE IF NOT EXISTS supporting_evidence (
  evidence_id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL,
  uploaded_by TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_type TEXT NOT NULL,
  uploaded_at TEXT NOT NULL,
  FOREIGN KEY (report_id) REFERENCES problem_reports(report_id) ON DELETE CASCADE,
  FOREIGN KEY (uploaded_by) REFERENCES user_accounts(user_id) ON DELETE RESTRICT
);

-- 6. IoTSensor
CREATE TABLE IF NOT EXISTS iot_sensors (
  sensor_id TEXT PRIMARY KEY,
  location_id TEXT NOT NULL,
  sensor_type TEXT NOT NULL CHECK (
    sensor_type IN ('water_depth', 'road_vibration', 'traffic_density', 'visibility')
  ),
  source_type TEXT NOT NULL CHECK (
    source_type IN ('physical_iot', 'simulated_iot', 'external_api')
  ),
  sensor_status TEXT NOT NULL DEFAULT 'online' CHECK (
    sensor_status IN ('online', 'intermittent', 'offline')
  ),
  FOREIGN KEY (location_id) REFERENCES location_data(location_id) ON DELETE RESTRICT
);

-- 7. IncomingSensorData
CREATE TABLE IF NOT EXISTS incoming_sensor_data (
  reading_id TEXT PRIMARY KEY,
  sensor_id TEXT NOT NULL,
  report_id TEXT NULL,
  data_type TEXT NOT NULL,
  value DOUBLE PRECISION NOT NULL,
  unit TEXT NOT NULL,
  received_at TEXT NOT NULL,
  FOREIGN KEY (sensor_id) REFERENCES iot_sensors(sensor_id) ON DELETE CASCADE,
  FOREIGN KEY (report_id) REFERENCES problem_reports(report_id) ON DELETE SET NULL
);

-- 8. AIAnalysisRecord (Owns severity_level and priority_score)
CREATE TABLE IF NOT EXISTS ai_analysis_records (
  analysis_id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL,
  reading_id TEXT NULL,
  detected_problem TEXT NOT NULL,
  severity_level TEXT NOT NULL CHECK (
    severity_level IN ('low', 'medium', 'high', 'critical')
  ),
  priority_score INTEGER NOT NULL CHECK (priority_score >= 1 AND priority_score <= 100),
  confidence_score DOUBLE PRECISION NOT NULL CHECK (confidence_score >= 0 AND confidence_score <= 1),
  analyzed_at TEXT NOT NULL,
  FOREIGN KEY (report_id) REFERENCES problem_reports(report_id) ON DELETE CASCADE,
  FOREIGN KEY (reading_id) REFERENCES incoming_sensor_data(reading_id) ON DELETE SET NULL
);

-- 9. AlertRecord
CREATE TABLE IF NOT EXISTS alert_records (
  alert_id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  alert_type TEXT NOT NULL CHECK (
    alert_type IN ('new_issue', 'high_priority', 'waterlogging_warning', 'hazard_zone')
  ),
  message TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
  sent_at TEXT NOT NULL,
  FOREIGN KEY (report_id) REFERENCES problem_reports(report_id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES user_accounts(user_id) ON DELETE CASCADE
);

-- 10. MaintenanceAssignment
CREATE TABLE IF NOT EXISTS maintenance_assignments (
  assignment_id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL,
  assigned_to TEXT NOT NULL,
  assigned_by TEXT NOT NULL,
  assignment_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    assignment_status IN ('pending', 'accepted', 'in_progress', 'completed')
  ),
  assigned_at TEXT NOT NULL,
  due_date TEXT NOT NULL,
  FOREIGN KEY (report_id) REFERENCES problem_reports(report_id) ON DELETE CASCADE,
  FOREIGN KEY (assigned_to) REFERENCES user_accounts(user_id) ON DELETE RESTRICT,
  FOREIGN KEY (assigned_by) REFERENCES user_accounts(user_id) ON DELETE RESTRICT
);

-- 11. MaintenanceUpdate
CREATE TABLE IF NOT EXISTS maintenance_updates (
  update_id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  update_type TEXT NOT NULL CHECK (
    update_type IN ('inspection', 'progress', 'resolution')
  ),
  remarks TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (assignment_id) REFERENCES maintenance_assignments(assignment_id) ON DELETE CASCADE,
  FOREIGN KEY (updated_by) REFERENCES user_accounts(user_id) ON DELETE RESTRICT
);

-- 12. ReportHistory
CREATE TABLE IF NOT EXISTS report_history (
  history_id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL,
  changed_by TEXT NOT NULL,
  previous_status TEXT NULL CHECK (
    previous_status IS NULL OR previous_status IN (
      'submitted',
      'validated',
      'under_review',
      'assigned',
      'in_progress',
      'resolved',
      'rejected'
    )
  ),
  new_status TEXT NOT NULL CHECK (
    new_status IN (
      'submitted',
      'validated',
      'under_review',
      'assigned',
      'in_progress',
      'resolved',
      'rejected'
    )
  ),
  remarks TEXT NOT NULL,
  changed_at TEXT NOT NULL,
  FOREIGN KEY (report_id) REFERENCES problem_reports(report_id) ON DELETE CASCADE,
  FOREIGN KEY (changed_by) REFERENCES user_accounts(user_id) ON DELETE RESTRICT
);

-- Core Supporting Indexes
CREATE INDEX IF NOT EXISTS idx_problem_reports_status ON problem_reports(current_status);
CREATE INDEX IF NOT EXISTS idx_problem_reports_user ON problem_reports(user_id);
CREATE INDEX IF NOT EXISTS idx_problem_reports_location ON problem_reports(location_id);
CREATE INDEX IF NOT EXISTS idx_ai_analysis_report ON ai_analysis_records(report_id);
CREATE INDEX IF NOT EXISTS idx_ai_analysis_severity ON ai_analysis_records(severity_level, priority_score DESC);
CREATE INDEX IF NOT EXISTS idx_sensor_data_sensor ON incoming_sensor_data(sensor_id, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_user_unread ON alert_records(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_assignments_report ON maintenance_assignments(report_id);
CREATE INDEX IF NOT EXISTS idx_history_report ON report_history(report_id, changed_at DESC);

-- ----------------------------------------------------------------------------
-- 2. Seed Standard Problem Categories
-- ----------------------------------------------------------------------------
INSERT INTO categories (category_id, category_name, description) VALUES
  ('cat_pothole', 'Pothole & Road Damage', 'Damaged road surface, deep potholes, or asphalt collapse'),
  ('cat_waterlogging', 'Waterlogging', 'Standing water on roads caused by rainfall or blocked drainage'),
  ('cat_hazard', 'Accident-Prone Hazard', 'Road obstacles, broken dividers, blind turns, or uncovered manholes'),
  ('cat_streetlight', 'Streetlight Failure', 'Non-functional streetlights creating nighttime visibility hazards')
ON CONFLICT (category_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 3. Normalized Phone Uniqueness Constraint
-- ----------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_accounts_normalized_phone
ON user_accounts ((
  CASE
    WHEN length(replace(replace(trim(phone), ' ', ''), '-', '')) = 11
         AND substr(replace(replace(trim(phone), ' ', ''), '-', ''), 1, 2) = '01'
    THEN '+880' || substr(replace(replace(trim(phone), ' ', ''), '-', ''), 2)
    WHEN length(replace(replace(trim(phone), ' ', ''), '-', '')) = 13
         AND substr(replace(replace(trim(phone), ' ', ''), '-', ''), 1, 4) = '8801'
    THEN '+' || replace(replace(trim(phone), ' ', ''), '-', '')
    ELSE replace(replace(trim(phone), ' ', ''), '-', '')
  END
));

-- ----------------------------------------------------------------------------
-- 4. Serverless Persistence & Governance Tables (Vercel Operational Layer)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS revoked_sessions (
  sid TEXT PRIMARY KEY,
  expires_at BIGINT NOT NULL,
  revoked_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_revoked_sessions_expires
  ON revoked_sessions(expires_at);

CREATE TABLE IF NOT EXISTS governance_audit_logs (
  audit_id TEXT PRIMARY KEY,
  timestamp TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action_type TEXT NOT NULL,
  target_entity_type TEXT NOT NULL,
  target_entity_id TEXT NOT NULL,
  summary TEXT NOT NULL,
  correlation_id TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_governance_audit_ts
  ON governance_audit_logs(timestamp DESC);

CREATE TABLE IF NOT EXISTS rate_limit_buckets (
  bucket_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reset_at BIGINT NOT NULL
);

-- ----------------------------------------------------------------------------
-- 5. Record Schema Migration Versions (1..4)
-- ----------------------------------------------------------------------------
INSERT INTO schema_migrations (version, applied_at) VALUES
  (1, to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
  (2, to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
  (3, to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
  (4, to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
ON CONFLICT (version) DO NOTHING;

COMMIT;
