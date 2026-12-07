import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import type { AppDatabase } from '../db/types.ts';
import type { SrsRoleValue } from '../validation/validators.ts';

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

export type GovernanceTargetEntityType =
  | 'user_account'
  | 'problem_report'
  | 'maintenance_assignment'
  | 'iot_sensor';

export interface GovernanceAuditEntry {
  audit_id: string;
  timestamp: string;
  actor_id: string;
  actor_name: string;
  actor_role: SrsRoleValue | 'system';
  action_type: GovernanceActionType;
  target_entity_type: GovernanceTargetEntityType;
  target_entity_id: string;
  summary: string;
  correlation_id: string | null;
}

const requestContextStorage = new AsyncLocalStorage<{ correlationId: string }>();

export function runWithCorrelationContext<T>(correlationId: string, fn: () => T): T {
  return requestContextStorage.run({ correlationId }, fn);
}

export function getCurrentCorrelationId(): string | null {
  return requestContextStorage.getStore()?.correlationId ?? null;
}

export function sanitizeAuditSummary(raw: string): string {
  return raw
    .replace(/scrypt\$[^\s]+/gi, '[REDACTED_HASH]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/pothsheba_sid=[^;\s]+/gi, 'pothsheba_sid=[REDACTED]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
    .slice(0, 400);
}

export async function appendGovernanceAuditLog(
  db: AppDatabase,
  input: {
    actor_id: string;
    actor_name: string;
    actor_role: SrsRoleValue | 'system';
    action_type: GovernanceActionType;
    target_entity_type: GovernanceTargetEntityType;
    target_entity_id: string;
    summary: string;
    correlation_id?: string | null;
    timestamp?: string;
  }
): Promise<GovernanceAuditEntry> {
  const entry: GovernanceAuditEntry = {
    audit_id: `gov_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
    timestamp: input.timestamp ?? new Date().toISOString(),
    actor_id: input.actor_id,
    actor_name: input.actor_name.trim().slice(0, 120),
    actor_role: input.actor_role,
    action_type: input.action_type,
    target_entity_type: input.target_entity_type,
    target_entity_id: input.target_entity_id,
    summary: sanitizeAuditSummary(input.summary),
    correlation_id: input.correlation_id ?? getCurrentCorrelationId(),
  };

  await db.run(
    `INSERT INTO governance_audit_logs (
       audit_id, timestamp, actor_id, actor_name, actor_role,
       action_type, target_entity_type, target_entity_id, summary, correlation_id
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    entry.audit_id,
    entry.timestamp,
    entry.actor_id,
    entry.actor_name,
    entry.actor_role,
    entry.action_type,
    entry.target_entity_type,
    entry.target_entity_id,
    entry.summary,
    entry.correlation_id
  );

  return entry;
}

export async function readGovernanceAuditEntries(db: AppDatabase): Promise<GovernanceAuditEntry[]> {
  return db.all<GovernanceAuditEntry>(
    `SELECT audit_id, timestamp, actor_id, actor_name, actor_role,
            action_type, target_entity_type, target_entity_id, summary, correlation_id
     FROM governance_audit_logs
     ORDER BY timestamp DESC, audit_id DESC`
  );
}

export async function countGovernanceAuditEntries(db: AppDatabase): Promise<number> {
  const row = await db.get<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM governance_audit_logs`
  );
  return Number(row?.cnt ?? 0);
}
