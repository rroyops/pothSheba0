import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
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
const memoryAuditStore = new WeakMap<DatabaseSync, GovernanceAuditEntry[]>();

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

function resolveGovernanceLogPath(db: DatabaseSync): string | null {
  try {
    const rows = db.prepare('PRAGMA database_list;').all() as Array<{
      seq: number;
      name: string;
      file: string;
    }>;
    const mainDb = rows.find((r) => r.name === 'main');
    if (!mainDb || !mainDb.file || mainDb.file.trim() === '') {
      return null;
    }
    return `${mainDb.file}.governance-audit.jsonl`;
  } catch {
    return null;
  }
}

export function appendGovernanceAuditLog(
  db: DatabaseSync,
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
): GovernanceAuditEntry {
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

  const logPath = resolveGovernanceLogPath(db);
  if (!logPath) {
    const existing = memoryAuditStore.get(db) ?? [];
    existing.push(entry);
    memoryAuditStore.set(db, existing);
    return entry;
  }

  fs.mkdirSync(path.dirname(logPath), { recursive: true });
  fs.appendFileSync(logPath, `${JSON.stringify(entry)}\n`, {
    encoding: 'utf8',
    mode: 0o600,
  });
  return entry;
}

export function readGovernanceAuditEntries(db: DatabaseSync): GovernanceAuditEntry[] {
  const logPath = resolveGovernanceLogPath(db);
  if (!logPath) {
    return [...(memoryAuditStore.get(db) ?? [])].reverse();
  }

  if (!fs.existsSync(logPath)) {
    return [];
  }

  const content = fs.readFileSync(logPath, 'utf8');
  if (!content.trim()) {
    return [];
  }

  const entries: GovernanceAuditEntry[] = [];
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed) as GovernanceAuditEntry;
      if (parsed && typeof parsed.audit_id === 'string' && typeof parsed.action_type === 'string') {
        entries.push(parsed);
      }
    } catch {
      // Ignore any malformed trailing line safely without deleting prior records
    }
  }

  return entries.reverse();
}

export function countGovernanceAuditEntries(db: DatabaseSync): number {
  return readGovernanceAuditEntries(db).length;
}
