-- Operational tables for stateless serverless persistence (sessions, audit log, rate limits)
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
