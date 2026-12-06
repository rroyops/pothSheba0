import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { getBilingualCategoryMeta } from '../../shared/categories.ts';
import type { BilingualText } from '../../src/types/domain.ts';
import type { ReportStatusValue, SeverityLevelValue, SrsRoleValue } from '../validation/validators.ts';
import type { PublicUserAccount } from './authService.ts';

export const ALL_ALERT_TYPES = [
  'new_issue',
  'high_priority',
  'waterlogging_warning',
  'hazard_zone',
] as const;

export type AlertTypeValue = (typeof ALL_ALERT_TYPES)[number];

export const ALERT_RECIPIENT_ROLES: SrsRoleValue[] = [
  'municipal_authority',
  'traffic_safety',
  'administrator',
];

export const ALERT_EVALUATE_ROLES: SrsRoleValue[] = [
  'municipal_authority',
  'traffic_safety',
  'administrator',
];

export class AlertServiceError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const ALL_WORKFLOW_EVENTS = [
  'assignment_created',
  'maintenance_progress',
  'completion_requested',
  'report_resolved',
  'rework_requested',
  'authority_status_update',
] as const;

export type WorkflowEventValue = (typeof ALL_WORKFLOW_EVENTS)[number];

export interface StoredAlertPayload {
  summary: string;
  area_name: string;
  severity_level: SeverityLevelValue | null;
  priority_score: number | null;
  is_simulated: boolean;
  sensor_id: string | null;
  sensor_metric: string | null;
  workflow_event?: WorkflowEventValue | null;
  dedupe_key?: string | null;
}

export interface AlertRecordDto {
  alert_id: string;
  report_id: string;
  user_id: string;
  alert_type: AlertTypeValue;
  message: string;
  area_name: string;
  severity_level: SeverityLevelValue | null;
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
    current_status: ReportStatusValue;
    area_name: string;
    latitude: number;
    longitude: number;
  };
}

export function serializeAlertMessage(payload: StoredAlertPayload): string {
  return JSON.stringify(payload);
}

export function parseStoredAlertMessage(raw: string): StoredAlertPayload {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Partial<StoredAlertPayload>;
      if (typeof parsed.summary === 'string' && parsed.summary.trim().length > 0) {
        const workflowEvent =
          typeof parsed.workflow_event === 'string' &&
          ALL_WORKFLOW_EVENTS.includes(parsed.workflow_event as WorkflowEventValue)
            ? (parsed.workflow_event as WorkflowEventValue)
            : null;
        return {
          summary: parsed.summary,
          area_name: typeof parsed.area_name === 'string' ? parsed.area_name : '',
          severity_level:
            parsed.severity_level === 'low' ||
            parsed.severity_level === 'medium' ||
            parsed.severity_level === 'high' ||
            parsed.severity_level === 'critical'
              ? parsed.severity_level
              : null,
          priority_score:
            typeof parsed.priority_score === 'number' && Number.isFinite(parsed.priority_score)
              ? parsed.priority_score
              : null,
          is_simulated: parsed.is_simulated === true,
          sensor_id: typeof parsed.sensor_id === 'string' ? parsed.sensor_id : null,
          sensor_metric: typeof parsed.sensor_metric === 'string' ? parsed.sensor_metric : null,
          workflow_event: workflowEvent,
          dedupe_key: typeof parsed.dedupe_key === 'string' ? parsed.dedupe_key : null,
        };
      }
    } catch {
      // Fallback to plain text below
    }
  }

  return {
    summary: trimmed,
    area_name: '',
    severity_level: null,
    priority_score: null,
    is_simulated: trimmed.includes('[SIMULATED]'),
    sensor_id: null,
    sensor_metric: null,
    workflow_event: null,
    dedupe_key: null,
  };
}

function buildAlertSummary(params: {
  alertType: AlertTypeValue;
  reportId: string;
  title: string;
  areaName: string;
  severityLevel?: SeverityLevelValue | null;
  priorityScore?: number | null;
  isSimulated?: boolean;
  sensorId?: string | null;
  sensorMetric?: string | null;
}): string {
  const simPrefix = params.isSimulated ? '[SIMULATED] ' : '';
  switch (params.alertType) {
    case 'new_issue':
      return `${simPrefix}New road report ${params.reportId} (${params.areaName}): ${params.title}`;
    case 'high_priority':
      return `${simPrefix}High-priority triage on ${params.reportId} (${params.areaName}) — severity: ${params.severityLevel ?? 'high'}, score: ${params.priorityScore ?? 'N/A'}/100`;
    case 'waterlogging_warning':
      return params.sensorMetric
        ? `${simPrefix}Waterlogging threshold triggered near ${params.areaName} (${params.sensorId ?? 'sensor'}: ${params.sensorMetric}) for ${params.reportId}`
        : `${simPrefix}Waterlogging warning reported at ${params.areaName} (${params.reportId}): ${params.title}`;
    case 'hazard_zone':
      return params.sensorMetric
        ? `${simPrefix}Road hazard threshold triggered at ${params.areaName} (${params.sensorId ?? 'sensor'}: ${params.sensorMetric}) for ${params.reportId}`
        : `${simPrefix}Accident-prone hazard reported at ${params.areaName} (${params.reportId}): ${params.title}`;
  }
}

export function dispatchWorkflowAlerts(
  db: DatabaseSync,
  params: {
    reportId: string;
    areaName: string;
    summary: string;
    alertType: AlertTypeValue;
    workflowEvent: WorkflowEventValue;
    dedupeKey: string;
    targetUserIds?: string[];
    targetRoles?: SrsRoleValue[];
  }
): number {
  const recipientIds = new Set<string>();

  for (const uid of params.targetUserIds ?? []) {
    if (uid && uid.trim()) {
      const activeUser = db
        .prepare(`SELECT user_id FROM user_accounts WHERE user_id = ? AND account_status = 'active'`)
        .get(uid.trim()) as { user_id: string } | undefined;
      if (activeUser) {
        recipientIds.add(activeUser.user_id);
      }
    }
  }

  if (params.targetRoles && params.targetRoles.length > 0) {
    const placeholders = params.targetRoles.map(() => '?').join(', ');
    const roleUsers = db
      .prepare(
        `SELECT user_id FROM user_accounts
         WHERE account_status = 'active' AND role IN (${placeholders})`
      )
      .all(...params.targetRoles) as Array<{ user_id: string }>;
    for (const u of roleUsers) {
      recipientIds.add(u.user_id);
    }
  }

  if (recipientIds.size === 0) {
    return 0;
  }

  const existingRowsStmt = db.prepare(
    `SELECT message FROM alert_records WHERE report_id = ? AND user_id = ?`
  );
  const insertStmt = db.prepare(
    `INSERT INTO alert_records (alert_id, report_id, user_id, alert_type, message, is_read, sent_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`
  );

  const serializedMessage = serializeAlertMessage({
    summary: params.summary,
    area_name: params.areaName,
    severity_level: null,
    priority_score: null,
    is_simulated: false,
    sensor_id: null,
    sensor_metric: null,
    workflow_event: params.workflowEvent,
    dedupe_key: params.dedupeKey,
  });

  const sentAt = new Date().toISOString();
  let createdCount = 0;

  for (const userId of recipientIds) {
    const existingForUser = existingRowsStmt.all(params.reportId, userId) as Array<{
      message: string;
    }>;
    const alreadySent = existingForUser.some(
      (row) => parseStoredAlertMessage(row.message).dedupe_key === params.dedupeKey
    );
    if (alreadySent) {
      continue;
    }

    const alertId = `alt_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    insertStmt.run(
      alertId,
      params.reportId,
      userId,
      params.alertType,
      serializedMessage,
      sentAt
    );
    createdCount += 1;
  }

  return createdCount;
}

export function dispatchAlertsForReport(
  db: DatabaseSync,
  params: {
    reportId: string;
    areaName: string;
    title: string;
    alertTypes: AlertTypeValue[];
    severityLevel?: SeverityLevelValue | null;
    priorityScore?: number | null;
    isSimulated?: boolean;
    sensorId?: string | null;
    sensorMetric?: string | null;
  }
): number {
  const uniqueTypes = Array.from(new Set(params.alertTypes)).filter((t) =>
    ALL_ALERT_TYPES.includes(t)
  );
  if (uniqueTypes.length === 0) {
    return 0;
  }

  const recipients = db
    .prepare(
      `SELECT user_id
       FROM user_accounts
       WHERE account_status = 'active'
         AND role IN ('municipal_authority', 'traffic_safety', 'administrator')`
    )
    .all() as Array<{ user_id: string }>;

  if (recipients.length === 0) {
    return 0;
  }

  const existingStmt = db.prepare(
    `SELECT alert_id, message FROM alert_records
     WHERE report_id = ? AND user_id = ? AND alert_type = ?`
  );
  const insertStmt = db.prepare(
    `INSERT INTO alert_records (alert_id, report_id, user_id, alert_type, message, is_read, sent_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`
  );

  let createdCount = 0;
  const sentAt = new Date().toISOString();

  for (const alertType of uniqueTypes) {
    const summary = buildAlertSummary({
      alertType,
      reportId: params.reportId,
      title: params.title,
      areaName: params.areaName,
      severityLevel: params.severityLevel ?? null,
      priorityScore: params.priorityScore ?? null,
      isSimulated: params.isSimulated === true,
      sensorId: params.sensorId ?? null,
      sensorMetric: params.sensorMetric ?? null,
    });

    const serializedMessage = serializeAlertMessage({
      summary,
      area_name: params.areaName,
      severity_level: params.severityLevel ?? null,
      priority_score: params.priorityScore ?? null,
      is_simulated: params.isSimulated === true,
      sensor_id: params.sensorId ?? null,
      sensor_metric: params.sensorMetric ?? null,
      workflow_event: null,
      dedupe_key: `report:${params.reportId}:${alertType}`,
    });

    for (const recipient of recipients) {
      const existing = existingStmt.all(params.reportId, recipient.user_id, alertType) as Array<{
        alert_id: string;
        message: string;
      }>;
      const hasCoreAlert = existing.some(
        (row) => parseStoredAlertMessage(row.message).workflow_event === null
      );
      if (hasCoreAlert) {
        continue;
      }

      const alertId = `alt_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      insertStmt.run(
        alertId,
        params.reportId,
        recipient.user_id,
        alertType,
        serializedMessage,
        sentAt
      );
      createdCount += 1;
    }
  }

  return createdCount;
}

interface RawAlertRow {
  alert_id: string;
  report_id: string;
  user_id: string;
  alert_type: AlertTypeValue;
  message: string;
  is_read: number;
  sent_at: string;
  report_title: string;
  category_id: string;
  category_name: string;
  current_status: ReportStatusValue;
  area_name: string;
  latitude: number;
  longitude: number;
}

function mapRawAlertRow(row: RawAlertRow): AlertRecordDto {
  const parsed = parseStoredAlertMessage(row.message);
  const catMeta = getBilingualCategoryMeta(row.category_id);

  return {
    alert_id: row.alert_id,
    report_id: row.report_id,
    user_id: row.user_id,
    alert_type: row.alert_type,
    message: parsed.summary,
    area_name: parsed.area_name || row.area_name,
    severity_level: parsed.severity_level,
    priority_score: parsed.priority_score,
    is_simulated: parsed.is_simulated,
    sensor_id: parsed.sensor_id,
    sensor_metric: parsed.sensor_metric,
    workflow_event: parsed.workflow_event ?? null,
    is_read: row.is_read === 1,
    sent_at: row.sent_at,
    report: {
      report_id: row.report_id,
      title: row.report_title,
      category_id: row.category_id,
      category_name: catMeta?.category_name ?? { bn: row.category_name, en: row.category_name },
      current_status: row.current_status,
      area_name: row.area_name,
      latitude: row.latitude,
      longitude: row.longitude,
    },
  };
}

export function getUnreadAlertCount(db: DatabaseSync, userId: string): number {
  const row = db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM alert_records
       WHERE user_id = ? AND is_read = 0`
    )
    .get(userId) as { cnt: number };
  return row.cnt;
}

export function listUserAlerts(
  db: DatabaseSync,
  actor: PublicUserAccount,
  options?: { unread_only?: boolean; alert_type?: string; limit?: number }
): {
  alerts: AlertRecordDto[];
  unreadCount: number;
  isAlertRecipientRole: boolean;
} {
  const conditions = ['a.user_id = ?'];
  const params: Array<string | number> = [actor.user_id];

  if (options?.unread_only) {
    conditions.push('a.is_read = 0');
  }

  if (
    options?.alert_type &&
    options.alert_type !== 'all' &&
    ALL_ALERT_TYPES.includes(options.alert_type as AlertTypeValue)
  ) {
    conditions.push('a.alert_type = ?');
    params.push(options.alert_type);
  }

  const limitRaw = options?.limit ?? 60;
  const limit = Math.min(100, Math.max(1, Number.isFinite(limitRaw) ? limitRaw : 60));
  params.push(limit);

  const rows = db
    .prepare(
      `SELECT
         a.alert_id, a.report_id, a.user_id, a.alert_type, a.message, a.is_read, a.sent_at,
         r.title AS report_title, r.category_id, c.category_name, r.current_status,
         l.area_name, l.latitude, l.longitude
       FROM alert_records a
       JOIN problem_reports r ON r.report_id = a.report_id
       JOIN categories c ON c.category_id = r.category_id
       JOIN location_data l ON l.location_id = r.location_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY a.is_read ASC, a.sent_at DESC, a.rowid DESC
       LIMIT ?`
    )
    .all(...params) as unknown as RawAlertRow[];

  return {
    alerts: rows.map(mapRawAlertRow),
    unreadCount: getUnreadAlertCount(db, actor.user_id),
    isAlertRecipientRole: ALERT_RECIPIENT_ROLES.includes(actor.role),
  };
}

export function markAlertReadState(
  db: DatabaseSync,
  actor: PublicUserAccount,
  alertIdRaw: string,
  isRead: boolean
): { alert: AlertRecordDto; unreadCount: number } {
  const alertId = alertIdRaw.trim();
  if (!alertId) {
    throw new AlertServiceError(400, 'INVALID_ALERT_ID', 'Alert ID is required.');
  }

  const existing = db
    .prepare(`SELECT alert_id, user_id FROM alert_records WHERE alert_id = ?`)
    .get(alertId) as { alert_id: string; user_id: string } | undefined;

  if (!existing) {
    throw new AlertServiceError(404, 'ALERT_NOT_FOUND', 'Alert record not found.');
  }

  if (existing.user_id !== actor.user_id) {
    throw new AlertServiceError(
      403,
      'ALERT_ACCESS_DENIED',
      'You cannot modify alerts belonging to another user.'
    );
  }

  db.prepare(`UPDATE alert_records SET is_read = ? WHERE alert_id = ? AND user_id = ?`).run(
    isRead ? 1 : 0,
    alertId,
    actor.user_id
  );

  const updatedRow = db
    .prepare(
      `SELECT
         a.alert_id, a.report_id, a.user_id, a.alert_type, a.message, a.is_read, a.sent_at,
         r.title AS report_title, r.category_id, c.category_name, r.current_status,
         l.area_name, l.latitude, l.longitude
       FROM alert_records a
       JOIN problem_reports r ON r.report_id = a.report_id
       JOIN categories c ON c.category_id = r.category_id
       JOIN location_data l ON l.location_id = r.location_id
       WHERE a.alert_id = ?`
    )
    .get(alertId) as unknown as RawAlertRow;

  return {
    alert: mapRawAlertRow(updatedRow),
    unreadCount: getUnreadAlertCount(db, actor.user_id),
  };
}

export function markAllAlertsRead(
  db: DatabaseSync,
  actor: PublicUserAccount
): { updatedCount: number; unreadCount: number } {
  const result = db
    .prepare(`UPDATE alert_records SET is_read = 1 WHERE user_id = ? AND is_read = 0`)
    .run(actor.user_id);

  return {
    updatedCount: Number(result.changes ?? 0),
    unreadCount: getUnreadAlertCount(db, actor.user_id),
  };
}

export function evaluateAlertsForReport(
  db: DatabaseSync,
  actor: PublicUserAccount,
  reportIdRaw: string
): { createdCount: number; unreadCount: number } {
  if (!ALERT_EVALUATE_ROLES.includes(actor.role)) {
    throw new AlertServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Only Municipal Authority, Traffic & Safety, or Administrator may evaluate system alerts.'
    );
  }

  const reportId = reportIdRaw.trim();
  if (!reportId) {
    throw new AlertServiceError(400, 'INVALID_REPORT_ID', 'report_id is required.');
  }

  const report = db
    .prepare(
      `SELECT
         r.report_id, r.title, r.category_id, l.area_name,
         a.severity_level, a.priority_score
       FROM problem_reports r
       JOIN location_data l ON l.location_id = r.location_id
       LEFT JOIN ai_analysis_records a ON a.analysis_id = (
         SELECT a2.analysis_id
         FROM ai_analysis_records a2
         WHERE a2.report_id = r.report_id
         ORDER BY a2.analyzed_at DESC, a2.rowid DESC
         LIMIT 1
       )
       WHERE upper(r.report_id) = upper(?)`
    )
    .get(reportId) as
    | {
        report_id: string;
        title: string;
        category_id: string;
        area_name: string;
        severity_level: SeverityLevelValue | null;
        priority_score: number | null;
      }
    | undefined;

  if (!report) {
    throw new AlertServiceError(404, 'REPORT_NOT_FOUND', 'ProblemReport not found.');
  }

  const alertTypes: AlertTypeValue[] = ['new_issue'];
  if (report.category_id === 'cat_waterlogging') {
    alertTypes.push('waterlogging_warning');
  }
  if (report.category_id === 'cat_hazard') {
    alertTypes.push('hazard_zone');
  }
  if (
    report.severity_level === 'high' ||
    report.severity_level === 'critical' ||
    (report.priority_score !== null && report.priority_score >= 60)
  ) {
    alertTypes.push('high_priority');
  }

  let createdCount = 0;
  db.exec('BEGIN IMMEDIATE;');
  try {
    createdCount = dispatchAlertsForReport(db, {
      reportId: report.report_id,
      areaName: report.area_name,
      title: report.title,
      alertTypes,
      severityLevel: report.severity_level,
      priorityScore: report.priority_score,
    });
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return {
    createdCount,
    unreadCount: getUnreadAlertCount(db, actor.user_id),
  };
}
