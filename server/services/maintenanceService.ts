import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { getBilingualCategoryMeta } from '../../shared/categories.ts';
import {
  ALL_RESOLUTION_DECISIONS,
  AUTHORITY_MUTATE_ROLES,
  AUTHORITY_REVIEW_INSPECT_ROLES,
  MAINTENANCE_QUEUE_ROLES,
  getNextAssignmentStatus,
  validateAssignmentInput,
  validateAuthorityReportUpdateInput,
  validateMaintenanceUpdateInput,
  type AssignmentStatusValue,
  type MaintenanceUpdateTypeValue,
  type ResolutionDecisionValue,
} from '../../shared/workflow.ts';
import type { BilingualText, PriorityLevel } from '../../src/types/domain.ts';
import {
  ALL_REPORT_STATUSES,
  getPriorityLevelFromScore,
  type ReportStatusValue,
  type SeverityLevelValue,
  type SrsRoleValue,
} from '../validation/validators.ts';
import {
  listAIAnalyses,
  parseStoredDetectedProblem,
  type AIAnalysisDto,
  type AnalysisSource,
} from './aiAnalysisService.ts';
import { dispatchWorkflowAlerts } from './alertService.ts';
import type { PublicUserAccount } from './authService.ts';
import type { ReportHistoryDto, SupportingEvidenceDto } from './reportService.ts';

export class MaintenanceServiceError extends Error {
  status: number;
  code: string;
  issues?: Array<{ field: string; code: string; message: string }>;

  constructor(
    status: number,
    code: string,
    message: string,
    issues?: Array<{ field: string; code: string; message: string }>
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.issues = issues;
  }
}

export interface MaintenanceTeamMemberDto {
  user_id: string;
  full_name: string;
  role: SrsRoleValue;
  account_status: 'active' | 'pending' | 'suspended';
  active_assignment_count: number;
  completed_assignment_count: number;
}

export interface MaintenanceUpdateDto {
  update_id: string;
  assignment_id: string;
  updated_by: string;
  updated_by_name: string;
  updated_by_role: SrsRoleValue;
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
  current_status: ReportStatusValue;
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
    role: SrsRoleValue;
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
  evidence: SupportingEvidenceDto[];
  analyses: AIAnalysisDto[];
  assignments: MaintenanceAssignmentDto[];
  history: ReportHistoryDto[];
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
    current_status: ReportStatusValue;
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
      role: SrsRoleValue;
    };
    evidence: SupportingEvidenceDto[];
    latest_analysis: {
      analysis_id: string;
      severity_level: SeverityLevelValue;
      priority_score: number;
      priority_level: PriorityLevel;
      analyzed_at: string;
    } | null;
  };
  updates: MaintenanceUpdateDto[];
  history: ReportHistoryDto[];
}

function escapeSqlLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, '\\$&');
}

function getCategoryBilingual(categoryId: string, categoryName: string): BilingualText {
  const meta = getBilingualCategoryMeta(categoryId);
  return meta?.category_name ?? { bn: categoryName, en: categoryName };
}

interface RawAuthorityRow {
  report_id: string;
  title: string;
  description: string;
  category_id: string;
  category_name: string;
  current_status: ReportStatusValue;
  submitted_at: string;
  location_id: string;
  latitude: number;
  longitude: number;
  address: string;
  area_name: string;
  reporter_name: string;
  reporter_role: SrsRoleValue;
  evidence_count: number;
  analysis_id: string | null;
  severity_level: SeverityLevelValue | null;
  priority_score: number | null;
  detected_problem: string | null;
  analyzed_at: string | null;
  assignment_id: string | null;
  assigned_to: string | null;
  assigned_to_name: string | null;
  assignment_status: AssignmentStatusValue | null;
  assigned_at: string | null;
  due_date: string | null;
}

function mapRawAuthorityRow(row: RawAuthorityRow): AuthorityReviewSummaryDto {
  const parsedAi = row.detected_problem ? parseStoredDetectedProblem(row.detected_problem) : null;
  const needsVerification =
    row.assignment_status === 'completed' &&
    row.current_status !== 'resolved' &&
    row.current_status !== 'rejected';

  return {
    report_id: row.report_id,
    title: row.title,
    description: row.description,
    category_id: row.category_id,
    category_name: getCategoryBilingual(row.category_id, row.category_name),
    current_status: row.current_status,
    submitted_at: row.submitted_at,
    location: {
      location_id: row.location_id,
      latitude: row.latitude,
      longitude: row.longitude,
      address: row.address,
      area_name: row.area_name,
    },
    // Protect reporter contact information (no email/phone/user_id exposed in review feeds)
    reporter: {
      full_name: row.reporter_name,
      role: row.reporter_role,
    },
    evidence_count: row.evidence_count,
    latest_analysis:
      row.analysis_id && row.severity_level && row.priority_score !== null && row.analyzed_at
        ? {
            analysis_id: row.analysis_id,
            severity_level: row.severity_level,
            priority_score: row.priority_score,
            priority_level: getPriorityLevelFromScore(row.priority_score),
            analysis_source: parsedAi?.analysis_source ?? 'rule_based_fallback',
            analyzed_at: row.analyzed_at,
          }
        : null,
    latest_assignment:
      row.assignment_id &&
      row.assigned_to &&
      row.assigned_to_name &&
      row.assignment_status &&
      row.assigned_at &&
      row.due_date
        ? {
            assignment_id: row.assignment_id,
            assigned_to: row.assigned_to,
            assigned_to_name: row.assigned_to_name,
            assignment_status: row.assignment_status,
            assigned_at: row.assigned_at,
            due_date: row.due_date,
          }
        : null,
    needs_resolution_verification: needsVerification,
  };
}

export function listAuthorityReviewReports(
  db: DatabaseSync,
  actor: PublicUserAccount,
  filters?: {
    status?: string;
    category_id?: string;
    q?: string;
  }
): AuthorityReviewSummaryDto[] {
  if (!AUTHORITY_REVIEW_INSPECT_ROLES.includes(actor.role)) {
    throw new MaintenanceServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Only Municipal Authority, Traffic & Safety Authority, or Administrator may inspect authority reviews.'
    );
  }

  const conditions: string[] = [];
  const params: Array<string> = [];

  const status = filters?.status?.trim() ?? '';
  if (status && status !== 'all' && ALL_REPORT_STATUSES.includes(status as ReportStatusValue)) {
    conditions.push('r.current_status = ?');
    params.push(status);
  }

  const categoryId = filters?.category_id?.trim() ?? '';
  if (categoryId && categoryId !== 'all') {
    conditions.push('r.category_id = ?');
    params.push(categoryId);
  }

  const query = filters?.q?.trim() ?? '';
  if (query.length > 0) {
    const likeTerm = `%${escapeSqlLikePattern(query)}%`;
    conditions.push(
      "(upper(r.report_id) LIKE upper(?) ESCAPE '\\' OR lower(r.title) LIKE lower(?) ESCAPE '\\' OR lower(l.area_name) LIKE lower(?) ESCAPE '\\')"
    );
    params.push(likeTerm, likeTerm, likeTerm);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const rows = db
    .prepare(
      `SELECT
         r.report_id, r.title, r.description, r.category_id, r.current_status, r.submitted_at,
         l.location_id, l.latitude, l.longitude, l.address, l.area_name,
         c.category_name,
         u.full_name AS reporter_name, u.role AS reporter_role,
         (SELECT COUNT(*) FROM supporting_evidence se WHERE se.report_id = r.report_id) AS evidence_count,
         a.analysis_id, a.severity_level, a.priority_score, a.detected_problem, a.analyzed_at,
         ma.assignment_id, ma.assigned_to, assignee.full_name AS assigned_to_name,
         ma.assignment_status, ma.assigned_at, ma.due_date
       FROM problem_reports r
       JOIN location_data l ON l.location_id = r.location_id
       JOIN categories c ON c.category_id = r.category_id
       JOIN user_accounts u ON u.user_id = r.user_id
       LEFT JOIN ai_analysis_records a ON a.analysis_id = (
         SELECT a2.analysis_id FROM ai_analysis_records a2
         WHERE a2.report_id = r.report_id
         ORDER BY a2.analyzed_at DESC, a2.rowid DESC
         LIMIT 1
       )
       LEFT JOIN maintenance_assignments ma ON ma.assignment_id = (
         SELECT ma2.assignment_id FROM maintenance_assignments ma2
         WHERE ma2.report_id = r.report_id
         ORDER BY ma2.assigned_at DESC, ma2.rowid DESC
         LIMIT 1
       )
       LEFT JOIN user_accounts assignee ON assignee.user_id = ma.assigned_to
       ${whereClause}
       ORDER BY
         CASE WHEN ma.assignment_status = 'completed' AND r.current_status != 'resolved' THEN 0 ELSE 1 END ASC,
         COALESCE(a.priority_score, 0) DESC,
         r.submitted_at DESC`
    )
    .all(...params) as unknown as RawAuthorityRow[];

  return rows.map(mapRawAuthorityRow);
}

function queryUpdatesForAssignment(db: DatabaseSync, assignmentId: string): MaintenanceUpdateDto[] {
  return db
    .prepare(
      `SELECT
         mu.update_id, mu.assignment_id, mu.updated_by,
         u.full_name AS updated_by_name, u.role AS updated_by_role,
         mu.update_type, mu.remarks, mu.updated_at
       FROM maintenance_updates mu
       JOIN user_accounts u ON u.user_id = mu.updated_by
       WHERE mu.assignment_id = ?
       ORDER BY mu.updated_at ASC, mu.rowid ASC`
    )
    .all(assignmentId) as unknown as MaintenanceUpdateDto[];
}

function queryHistoryForReport(db: DatabaseSync, reportId: string): ReportHistoryDto[] {
  return db
    .prepare(
      `SELECT
         h.history_id, h.report_id, h.changed_by,
         u.full_name AS changed_by_name, u.role AS changed_by_role,
         h.previous_status, h.new_status, h.remarks, h.changed_at
       FROM report_history h
       JOIN user_accounts u ON u.user_id = h.changed_by
       WHERE h.report_id = ?
       ORDER BY h.changed_at ASC, h.rowid ASC`
    )
    .all(reportId) as unknown as ReportHistoryDto[];
}

export function getAuthorityReviewDetail(
  db: DatabaseSync,
  actor: PublicUserAccount,
  reportIdRaw: string
): AuthorityReviewDetailDto {
  if (!AUTHORITY_REVIEW_INSPECT_ROLES.includes(actor.role)) {
    throw new MaintenanceServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Your role is not authorized to view authority review details.'
    );
  }

  const reportId = reportIdRaw.trim();
  const row = db
    .prepare(
      `SELECT
         r.report_id, r.title, r.description, r.category_id, r.current_status, r.submitted_at,
         l.location_id, l.latitude, l.longitude, l.address, l.area_name,
         c.category_name,
         u.full_name AS reporter_name, u.role AS reporter_role,
         (SELECT COUNT(*) FROM supporting_evidence se WHERE se.report_id = r.report_id) AS evidence_count,
         a.analysis_id, a.severity_level, a.priority_score, a.detected_problem, a.analyzed_at,
         ma.assignment_id, ma.assigned_to, assignee.full_name AS assigned_to_name,
         ma.assignment_status, ma.assigned_at, ma.due_date
       FROM problem_reports r
       JOIN location_data l ON l.location_id = r.location_id
       JOIN categories c ON c.category_id = r.category_id
       JOIN user_accounts u ON u.user_id = r.user_id
       LEFT JOIN ai_analysis_records a ON a.analysis_id = (
         SELECT a2.analysis_id FROM ai_analysis_records a2
         WHERE a2.report_id = r.report_id
         ORDER BY a2.analyzed_at DESC, a2.rowid DESC
         LIMIT 1
       )
       LEFT JOIN maintenance_assignments ma ON ma.assignment_id = (
         SELECT ma2.assignment_id FROM maintenance_assignments ma2
         WHERE ma2.report_id = r.report_id
         ORDER BY ma2.assigned_at DESC, ma2.rowid DESC
         LIMIT 1
       )
       LEFT JOIN user_accounts assignee ON assignee.user_id = ma.assigned_to
       WHERE upper(r.report_id) = upper(?)`
    )
    .get(reportId) as RawAuthorityRow | undefined;

  if (!row) {
    throw new MaintenanceServiceError(404, 'REPORT_NOT_FOUND', 'ProblemReport not found.');
  }

  const summary = mapRawAuthorityRow(row);

  const evidence = db
    .prepare(
      `SELECT evidence_id, report_id, uploaded_by, file_type, uploaded_at
       FROM supporting_evidence
       WHERE report_id = ?
       ORDER BY uploaded_at ASC, rowid ASC`
    )
    .all(row.report_id) as unknown as SupportingEvidenceDto[];

  const analyses = listAIAnalyses(db, actor, row.report_id);

  const assignmentRows = db
    .prepare(
      `SELECT
         ma.assignment_id, ma.report_id, ma.assigned_to,
         to_u.full_name AS assigned_to_name,
         ma.assigned_by, by_u.full_name AS assigned_by_name,
         ma.assignment_status, ma.assigned_at, ma.due_date
       FROM maintenance_assignments ma
       JOIN user_accounts to_u ON to_u.user_id = ma.assigned_to
       JOIN user_accounts by_u ON by_u.user_id = ma.assigned_by
       WHERE ma.report_id = ?
       ORDER BY ma.assigned_at DESC, ma.rowid DESC`
    )
    .all(row.report_id) as unknown as Array<Omit<MaintenanceAssignmentDto, 'updates'>>;

  const assignments: MaintenanceAssignmentDto[] = assignmentRows.map((a) => ({
    ...a,
    updates: queryUpdatesForAssignment(db, a.assignment_id),
  }));

  const history = queryHistoryForReport(db, row.report_id);

  return {
    ...summary,
    evidence,
    analyses,
    assignments,
    history,
  };
}

// FR10: Authorized Municipal Authority / Administrator update of report details with audit history
export function updateReportDetailsByAuthority(
  db: DatabaseSync,
  actor: PublicUserAccount,
  reportIdRaw: string,
  input: {
    title?: unknown;
    description?: unknown;
    category_id?: unknown;
    address?: unknown;
    area_name?: unknown;
    remarks?: unknown;
  }
): AuthorityReviewDetailDto {
  if (!AUTHORITY_MUTATE_ROLES.includes(actor.role)) {
    throw new MaintenanceServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Only Municipal Authority or Administrator may update report details.'
    );
  }

  const validation = validateAuthorityReportUpdateInput(input);
  if (!validation.valid) {
    throw new MaintenanceServiceError(
      400,
      'VALIDATION_ERROR',
      validation.issues[0]?.message ?? 'Invalid report update payload.',
      validation.issues
    );
  }

  const reportId = reportIdRaw.trim();
  const existing = db
    .prepare(
      `SELECT
         r.report_id, r.location_id, r.title, r.description, r.category_id, r.current_status,
         l.address, l.area_name
       FROM problem_reports r
       JOIN location_data l ON l.location_id = r.location_id
       WHERE upper(r.report_id) = upper(?)`
    )
    .get(reportId) as
    | {
        report_id: string;
        location_id: string;
        title: string;
        description: string;
        category_id: string;
        current_status: ReportStatusValue;
        address: string;
        area_name: string;
      }
    | undefined;

  if (!existing) {
    throw new MaintenanceServiceError(404, 'REPORT_NOT_FOUND', 'ProblemReport not found.');
  }

  const nextTitle = typeof input.title === 'string' ? input.title.trim() : existing.title;
  const nextDescription =
    typeof input.description === 'string' ? input.description.trim() : existing.description;
  const nextCategoryId =
    typeof input.category_id === 'string' ? input.category_id.trim() : existing.category_id;
  const nextAddress = typeof input.address === 'string' ? input.address.trim() : existing.address;
  const nextAreaName =
    typeof input.area_name === 'string' ? input.area_name.trim() : existing.area_name;
  const remarks = String(input.remarks).trim();

  if (nextCategoryId !== existing.category_id) {
    const cat = db
      .prepare(`SELECT category_id FROM categories WHERE category_id = ?`)
      .get(nextCategoryId) as { category_id: string } | undefined;
    if (!cat) {
      throw new MaintenanceServiceError(400, 'UNKNOWN_CATEGORY_ID', 'Selected category does not exist.');
    }
  }

  const changedFields: string[] = [];
  if (nextTitle !== existing.title) changedFields.push('title');
  if (nextDescription !== existing.description) changedFields.push('description');
  if (nextCategoryId !== existing.category_id) changedFields.push('category');
  if (nextAddress !== existing.address) changedFields.push('address');
  if (nextAreaName !== existing.area_name) changedFields.push('area_name');

  if (changedFields.length === 0) {
    throw new MaintenanceServiceError(
      400,
      'NO_CHANGES_DETECTED',
      'Modify at least one report field to save an FR10 update.'
    );
  }

  const changedAt = new Date().toISOString();
  const historyId = `hist_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const auditRemarks = `[FR10 Update: ${changedFields.join(', ')}] ${remarks}`;

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(
      `UPDATE problem_reports
       SET title = ?, description = ?, category_id = ?
       WHERE report_id = ?`
    ).run(nextTitle, nextDescription, nextCategoryId, existing.report_id);

    db.prepare(
      `UPDATE location_data
       SET address = ?, area_name = ?
       WHERE location_id = ?`
    ).run(nextAddress, nextAreaName, existing.location_id);

    db.prepare(
      `INSERT INTO report_history (
         history_id, report_id, changed_by, previous_status, new_status, remarks, changed_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      historyId,
      existing.report_id,
      actor.user_id,
      existing.current_status,
      existing.current_status,
      auditRemarks,
      changedAt
    );

    dispatchWorkflowAlerts(db, {
      reportId: existing.report_id,
      areaName: nextAreaName,
      summary: `Authority updated report ${existing.report_id} (${changedFields.join(', ')}): ${remarks}`,
      alertType: 'new_issue',
      workflowEvent: 'authority_status_update',
      dedupeKey: `fr10:${existing.report_id}:${historyId}`,
      targetRoles: ['municipal_authority', 'traffic_safety'],
    });

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return getAuthorityReviewDetail(db, actor, existing.report_id);
}

export function listAssignableMaintenanceTeams(
  db: DatabaseSync,
  actor: PublicUserAccount
): MaintenanceTeamMemberDto[] {
  if (!AUTHORITY_MUTATE_ROLES.includes(actor.role)) {
    throw new MaintenanceServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Only Municipal Authority or Administrator may list Maintenance Team assignees.'
    );
  }

  const rows = db
    .prepare(
      `SELECT
         u.user_id,
         u.full_name,
         u.role,
         u.account_status,
         (SELECT COUNT(*) FROM maintenance_assignments ma
          WHERE ma.assigned_to = u.user_id
            AND ma.assignment_status IN ('pending', 'accepted', 'in_progress')) AS active_assignment_count,
         (SELECT COUNT(*) FROM maintenance_assignments ma
          WHERE ma.assigned_to = u.user_id
            AND ma.assignment_status = 'completed') AS completed_assignment_count
       FROM user_accounts u
       WHERE u.role = 'maintenance_team' AND u.account_status = 'active'
       ORDER BY active_assignment_count ASC, u.full_name ASC`
    )
    .all() as unknown as MaintenanceTeamMemberDto[];

  return rows;
}

// FR24: Municipal Authority / Administrator assigns a report to a registered Maintenance Team user
export function createMaintenanceAssignment(
  db: DatabaseSync,
  actor: PublicUserAccount,
  input: {
    report_id?: unknown;
    assigned_to?: unknown;
    due_date?: unknown;
    remarks?: unknown;
  }
): MaintenanceAssignmentDto {
  if (!AUTHORITY_MUTATE_ROLES.includes(actor.role)) {
    throw new MaintenanceServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Only Municipal Authority or Administrator may assign maintenance tasks.'
    );
  }

  const validation = validateAssignmentInput(input);
  if (!validation.valid) {
    throw new MaintenanceServiceError(
      400,
      'VALIDATION_ERROR',
      validation.issues[0]?.message ?? 'Invalid maintenance assignment payload.',
      validation.issues
    );
  }

  const reportId = String(input.report_id).trim();
  const assignedTo = String(input.assigned_to).trim();
  const dueDate = String(input.due_date).trim();
  const extraRemarks = typeof input.remarks === 'string' ? input.remarks.trim() : '';

  const report = db
    .prepare(
      `SELECT r.report_id, r.title, r.current_status, l.area_name
       FROM problem_reports r
       JOIN location_data l ON l.location_id = r.location_id
       WHERE upper(r.report_id) = upper(?)`
    )
    .get(reportId) as
    | {
        report_id: string;
        title: string;
        current_status: ReportStatusValue;
        area_name: string;
      }
    | undefined;

  if (!report) {
    throw new MaintenanceServiceError(404, 'REPORT_NOT_FOUND', 'ProblemReport not found.');
  }

  if (report.current_status === 'resolved' || report.current_status === 'rejected') {
    throw new MaintenanceServiceError(
      409,
      'REPORT_ALREADY_CLOSED',
      'Resolved or rejected reports cannot be assigned for maintenance.'
    );
  }

  const assignee = db
    .prepare(
      `SELECT user_id, full_name, role, account_status
       FROM user_accounts
       WHERE user_id = ?`
    )
    .get(assignedTo) as
    | {
        user_id: string;
        full_name: string;
        role: SrsRoleValue;
        account_status: string;
      }
    | undefined;

  if (!assignee) {
    throw new MaintenanceServiceError(404, 'ASSIGNEE_NOT_FOUND', 'Target Maintenance Team account not found.');
  }

  if (assignee.role !== 'maintenance_team' || assignee.account_status !== 'active') {
    throw new MaintenanceServiceError(
      400,
      'INVALID_ASSIGNEE_ROLE',
      'Tasks may only be assigned to active Maintenance Team accounts.'
    );
  }

  const activeExisting = db
    .prepare(
      `SELECT assignment_id, assignment_status
       FROM maintenance_assignments
       WHERE report_id = ? AND assignment_status IN ('pending', 'accepted', 'in_progress')
       LIMIT 1`
    )
    .get(report.report_id) as { assignment_id: string; assignment_status: AssignmentStatusValue } | undefined;

  if (activeExisting) {
    throw new MaintenanceServiceError(
      409,
      'ACTIVE_ASSIGNMENT_EXISTS',
      `An active maintenance assignment (${activeExisting.assignment_id}) already exists for this report.`
    );
  }

  const unverifiedCompleted = db
    .prepare(
      `SELECT assignment_id FROM maintenance_assignments
       WHERE report_id = ? AND assignment_status = 'completed'
       LIMIT 1`
    )
    .get(report.report_id) as { assignment_id: string } | undefined;

  if (unverifiedCompleted) {
    throw new MaintenanceServiceError(
      409,
      'AWAITING_RESOLUTION_VERIFICATION',
      'A completion request already exists for this report; verify or return it before re-assigning.'
    );
  }

  const assignmentId = `asg_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const historyId = `hist_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const assignedAt = new Date().toISOString();
  const historyRemarks = extraRemarks
    ? `Assigned to ${assignee.full_name} (due ${dueDate}): ${extraRemarks}`
    : `Assigned to ${assignee.full_name} (due ${dueDate})`;

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(
      `INSERT INTO maintenance_assignments (
         assignment_id, report_id, assigned_to, assigned_by, assignment_status, assigned_at, due_date
       ) VALUES (?, ?, ?, ?, 'pending', ?, ?)`
    ).run(assignmentId, report.report_id, assignee.user_id, actor.user_id, assignedAt, dueDate);

    db.prepare(`UPDATE problem_reports SET current_status = 'assigned' WHERE report_id = ?`).run(
      report.report_id
    );

    db.prepare(
      `INSERT INTO report_history (
         history_id, report_id, changed_by, previous_status, new_status, remarks, changed_at
       ) VALUES (?, ?, ?, ?, 'assigned', ?, ?)`
    ).run(historyId, report.report_id, actor.user_id, report.current_status, historyRemarks, assignedAt);

    dispatchWorkflowAlerts(db, {
      reportId: report.report_id,
      areaName: report.area_name,
      summary: `Maintenance task ${assignmentId} assigned for ${report.report_id} (${report.area_name}), due ${dueDate}: ${report.title}`,
      alertType: 'high_priority',
      workflowEvent: 'assignment_created',
      dedupeKey: `assignment:${assignmentId}`,
      targetUserIds: [assignee.user_id],
    });

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return {
    assignment_id: assignmentId,
    report_id: report.report_id,
    assigned_to: assignee.user_id,
    assigned_to_name: assignee.full_name,
    assigned_by: actor.user_id,
    assigned_by_name: actor.full_name,
    assignment_status: 'pending',
    assigned_at: assignedAt,
    due_date: dueDate,
    updates: [],
  };
}

// FR25: Maintenance Queue listing (scoped strictly to assigned_to for maintenance_team!)
export function listMaintenanceAssignments(
  db: DatabaseSync,
  actor: PublicUserAccount,
  filters?: { assignment_status?: string }
): MaintenanceQueueItemDto[] {
  if (!MAINTENANCE_QUEUE_ROLES.includes(actor.role)) {
    throw new MaintenanceServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Your role is not authorized to view maintenance assignments.'
    );
  }

  const conditions: string[] = [];
  const params: Array<string> = [];

  if (actor.role === 'maintenance_team') {
    conditions.push('ma.assigned_to = ?');
    params.push(actor.user_id);
  }

  const statusFilter = filters?.assignment_status?.trim() ?? '';
  if (
    statusFilter &&
    statusFilter !== 'all' &&
    ['pending', 'accepted', 'in_progress', 'completed'].includes(statusFilter)
  ) {
    conditions.push('ma.assignment_status = ?');
    params.push(statusFilter);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const rows = db
    .prepare(
      `SELECT
         ma.assignment_id, ma.report_id, ma.assigned_to, to_u.full_name AS assigned_to_name,
         ma.assigned_by, by_u.full_name AS assigned_by_name,
         ma.assignment_status, ma.assigned_at, ma.due_date,
         r.title, r.description, r.category_id, c.category_name, r.current_status, r.submitted_at,
         l.location_id, l.latitude, l.longitude, l.address, l.area_name,
         rep_u.full_name AS reporter_name, rep_u.role AS reporter_role,
         a.analysis_id, a.severity_level, a.priority_score, a.analyzed_at
       FROM maintenance_assignments ma
       JOIN user_accounts to_u ON to_u.user_id = ma.assigned_to
       JOIN user_accounts by_u ON by_u.user_id = ma.assigned_by
       JOIN problem_reports r ON r.report_id = ma.report_id
       JOIN categories c ON c.category_id = r.category_id
       JOIN location_data l ON l.location_id = r.location_id
       JOIN user_accounts rep_u ON rep_u.user_id = r.user_id
       LEFT JOIN ai_analysis_records a ON a.analysis_id = (
         SELECT a2.analysis_id FROM ai_analysis_records a2
         WHERE a2.report_id = r.report_id
         ORDER BY a2.analyzed_at DESC, a2.rowid DESC
         LIMIT 1
       )
       ${whereClause}
       ORDER BY
         CASE ma.assignment_status
           WHEN 'pending' THEN 0
           WHEN 'accepted' THEN 1
           WHEN 'in_progress' THEN 2
           ELSE 3
         END ASC,
         ma.due_date ASC,
         ma.assigned_at DESC`
    )
    .all(...params) as unknown as Array<{
    assignment_id: string;
    report_id: string;
    assigned_to: string;
    assigned_to_name: string;
    assigned_by: string;
    assigned_by_name: string;
    assignment_status: AssignmentStatusValue;
    assigned_at: string;
    due_date: string;
    title: string;
    description: string;
    category_id: string;
    category_name: string;
    current_status: ReportStatusValue;
    submitted_at: string;
    location_id: string;
    latitude: number;
    longitude: number;
    address: string;
    area_name: string;
    reporter_name: string;
    reporter_role: SrsRoleValue;
    analysis_id: string | null;
    severity_level: SeverityLevelValue | null;
    priority_score: number | null;
    analyzed_at: string | null;
  }>;

  const evidenceStmt = db.prepare(
    `SELECT evidence_id, report_id, uploaded_by, file_type, uploaded_at
     FROM supporting_evidence
     WHERE report_id = ?
     ORDER BY uploaded_at ASC, rowid ASC`
  );

  return rows.map((row) => {
    const evidence = evidenceStmt.all(row.report_id) as unknown as SupportingEvidenceDto[];
    return {
      assignment_id: row.assignment_id,
      report_id: row.report_id,
      assigned_to: row.assigned_to,
      assigned_to_name: row.assigned_to_name,
      assigned_by: row.assigned_by,
      assigned_by_name: row.assigned_by_name,
      assignment_status: row.assignment_status,
      assigned_at: row.assigned_at,
      due_date: row.due_date,
      report: {
        report_id: row.report_id,
        title: row.title,
        description: row.description,
        category_id: row.category_id,
        category_name: getCategoryBilingual(row.category_id, row.category_name),
        current_status: row.current_status,
        submitted_at: row.submitted_at,
        location: {
          location_id: row.location_id,
          latitude: row.latitude,
          longitude: row.longitude,
          address: row.address,
          area_name: row.area_name,
        },
        reporter: {
          full_name: row.reporter_name,
          role: row.reporter_role,
        },
        evidence,
        latest_analysis:
          row.analysis_id && row.severity_level && row.priority_score !== null && row.analyzed_at
            ? {
                analysis_id: row.analysis_id,
                severity_level: row.severity_level,
                priority_score: row.priority_score,
                priority_level: getPriorityLevelFromScore(row.priority_score),
                analyzed_at: row.analyzed_at,
              }
            : null,
      },
      updates: queryUpdatesForAssignment(db, row.assignment_id),
      history: queryHistoryForReport(db, row.report_id),
    };
  });
}

// FR25 & FR26: Assigned Maintenance Team submits inspection, progress, or completion request
export function submitMaintenanceUpdate(
  db: DatabaseSync,
  actor: PublicUserAccount,
  assignmentIdRaw: string,
  input: {
    update_type?: unknown;
    remarks?: unknown;
  }
): MaintenanceQueueItemDto {
  if (actor.role !== 'maintenance_team') {
    throw new MaintenanceServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Only assigned Maintenance Team personnel may submit field progress or completion updates.'
    );
  }

  const validation = validateMaintenanceUpdateInput(input);
  if (!validation.valid) {
    throw new MaintenanceServiceError(
      400,
      'VALIDATION_ERROR',
      validation.issues[0]?.message ?? 'Invalid maintenance update payload.',
      validation.issues
    );
  }

  const assignmentId = assignmentIdRaw.trim();
  const assignment = db
    .prepare(
      `SELECT
         ma.assignment_id, ma.report_id, ma.assigned_to, ma.assigned_by, ma.assignment_status,
         r.current_status, r.title, l.area_name
       FROM maintenance_assignments ma
       JOIN problem_reports r ON r.report_id = ma.report_id
       JOIN location_data l ON l.location_id = r.location_id
       WHERE ma.assignment_id = ?`
    )
    .get(assignmentId) as
    | {
        assignment_id: string;
        report_id: string;
        assigned_to: string;
        assigned_by: string;
        assignment_status: AssignmentStatusValue;
        current_status: ReportStatusValue;
        title: string;
        area_name: string;
      }
    | undefined;

  if (!assignment) {
    throw new MaintenanceServiceError(404, 'ASSIGNMENT_NOT_FOUND', 'Maintenance assignment not found.');
  }

  if (assignment.assigned_to !== actor.user_id) {
    throw new MaintenanceServiceError(
      403,
      'ASSIGNMENT_ACCESS_DENIED',
      'You may only update maintenance assignments assigned to your own account.'
    );
  }

  if (assignment.current_status === 'resolved' || assignment.current_status === 'rejected') {
    throw new MaintenanceServiceError(
      409,
      'REPORT_ALREADY_CLOSED',
      'Cannot submit updates for a closed or resolved report.'
    );
  }

  if (assignment.assignment_status === 'completed') {
    throw new MaintenanceServiceError(
      409,
      'ASSIGNMENT_ALREADY_COMPLETED',
      'A completion request has already been submitted and is awaiting authority verification.'
    );
  }

  const updateType = String(input.update_type).trim() as MaintenanceUpdateTypeValue;
  const remarks = String(input.remarks).trim();
  const nextAssignmentStatus = getNextAssignmentStatus(assignment.assignment_status, updateType);
  const nextReportStatus: ReportStatusValue =
    updateType === 'progress' || updateType === 'resolution'
      ? 'in_progress'
      : assignment.current_status;

  const updateId = `upd_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const historyId = `hist_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const nowIso = new Date().toISOString();

  const historyRemarks =
    updateType === 'resolution'
      ? `[Completion Requested by ${actor.full_name}] ${remarks}`
      : `[Maintenance ${updateType} by ${actor.full_name}] ${remarks}`;

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(
      `INSERT INTO maintenance_updates (
         update_id, assignment_id, updated_by, update_type, remarks, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(updateId, assignment.assignment_id, actor.user_id, updateType, remarks, nowIso);

    if (nextAssignmentStatus !== assignment.assignment_status) {
      db.prepare(
        `UPDATE maintenance_assignments SET assignment_status = ? WHERE assignment_id = ?`
      ).run(nextAssignmentStatus, assignment.assignment_id);
    }

    if (nextReportStatus !== assignment.current_status) {
      db.prepare(`UPDATE problem_reports SET current_status = ? WHERE report_id = ?`).run(
        nextReportStatus,
        assignment.report_id
      );
    }

    db.prepare(
      `INSERT INTO report_history (
         history_id, report_id, changed_by, previous_status, new_status, remarks, changed_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      historyId,
      assignment.report_id,
      actor.user_id,
      assignment.current_status,
      nextReportStatus,
      historyRemarks,
      nowIso
    );

    const workflowEvent =
      updateType === 'resolution' ? 'completion_requested' : 'maintenance_progress';
    const summary =
      updateType === 'resolution'
        ? `Completion verification requested for ${assignment.report_id} (${assignment.area_name}) by ${actor.full_name}: ${remarks}`
        : `Maintenance ${updateType} update on ${assignment.report_id} (${assignment.area_name}) by ${actor.full_name}: ${remarks}`;

    dispatchWorkflowAlerts(db, {
      reportId: assignment.report_id,
      areaName: assignment.area_name,
      summary,
      alertType: 'high_priority',
      workflowEvent,
      dedupeKey: `maint-update:${updateId}`,
      targetUserIds: [assignment.assigned_by],
      targetRoles: ['municipal_authority', 'administrator'],
    });

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  const allItems = listMaintenanceAssignments(db, actor);
  const updated = allItems.find((item) => item.assignment_id === assignment.assignment_id);
  if (!updated) {
    throw new MaintenanceServiceError(500, 'INTERNAL_ERROR', 'Updated assignment could not be loaded.');
  }
  return updated;
}

// FR26: Authorized Municipal Authority or Administrator verifies completion request before resolving
export function verifyReportResolution(
  db: DatabaseSync,
  actor: PublicUserAccount,
  reportIdRaw: string,
  input: {
    decision?: unknown;
    remarks?: unknown;
  }
): AuthorityReviewDetailDto {
  if (!AUTHORITY_MUTATE_ROLES.includes(actor.role)) {
    throw new MaintenanceServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Only Municipal Authority or Administrator may verify and resolve maintenance reports.'
    );
  }

  const decision = typeof input.decision === 'string' ? input.decision.trim() : '';
  if (!ALL_RESOLUTION_DECISIONS.includes(decision as ResolutionDecisionValue)) {
    throw new MaintenanceServiceError(
      400,
      'INVALID_RESOLUTION_DECISION',
      'decision must be approve_resolved or return_to_in_progress.'
    );
  }

  const remarks = typeof input.remarks === 'string' ? input.remarks.trim() : '';
  if (remarks.length < 3 || remarks.length > 500) {
    throw new MaintenanceServiceError(
      400,
      'INVALID_REMARKS',
      'Verification remarks must be between 3 and 500 characters.'
    );
  }

  const reportId = reportIdRaw.trim();
  const report = db
    .prepare(
      `SELECT r.report_id, r.current_status, r.title, l.area_name
       FROM problem_reports r
       JOIN location_data l ON l.location_id = r.location_id
       WHERE upper(r.report_id) = upper(?)`
    )
    .get(reportId) as
    | {
        report_id: string;
        current_status: ReportStatusValue;
        title: string;
        area_name: string;
      }
    | undefined;

  if (!report) {
    throw new MaintenanceServiceError(404, 'REPORT_NOT_FOUND', 'ProblemReport not found.');
  }

  if (report.current_status === 'resolved') {
    throw new MaintenanceServiceError(
      409,
      'ALREADY_RESOLVED',
      'This report has already been verified and marked resolved.'
    );
  }

  const completedAssignment = db
    .prepare(
      `SELECT assignment_id, assigned_to
       FROM maintenance_assignments
       WHERE report_id = ? AND assignment_status = 'completed'
       ORDER BY assigned_at DESC, rowid DESC
       LIMIT 1`
    )
    .get(report.report_id) as { assignment_id: string; assigned_to: string } | undefined;

  if (!completedAssignment) {
    throw new MaintenanceServiceError(
      409,
      'NO_COMPLETION_REQUEST',
      'Cannot verify resolution until the assigned Maintenance Team submits a completion request.'
    );
  }

  const nowIso = new Date().toISOString();
  const historyId = `hist_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;

  db.exec('BEGIN IMMEDIATE;');
  try {
    if (decision === 'approve_resolved') {
      db.prepare(`UPDATE problem_reports SET current_status = 'resolved' WHERE report_id = ?`).run(
        report.report_id
      );

      db.prepare(
        `INSERT INTO report_history (
           history_id, report_id, changed_by, previous_status, new_status, remarks, changed_at
         ) VALUES (?, ?, ?, ?, 'resolved', ?, ?)`
      ).run(
        historyId,
        report.report_id,
        actor.user_id,
        report.current_status,
        `[Resolution Verified by ${actor.full_name}] ${remarks}`,
        nowIso
      );

      dispatchWorkflowAlerts(db, {
        reportId: report.report_id,
        areaName: report.area_name,
        summary: `Report ${report.report_id} (${report.area_name}) verified and marked RESOLVED by ${actor.full_name}: ${remarks}`,
        alertType: 'new_issue',
        workflowEvent: 'report_resolved',
        dedupeKey: `resolved:${report.report_id}:${historyId}`,
        targetUserIds: [completedAssignment.assigned_to],
        targetRoles: ['municipal_authority', 'traffic_safety', 'administrator'],
      });
    } else {
      const reworkUpdateId = `upd_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;

      db.prepare(
        `UPDATE maintenance_assignments SET assignment_status = 'in_progress' WHERE assignment_id = ?`
      ).run(completedAssignment.assignment_id);

      db.prepare(`UPDATE problem_reports SET current_status = 'in_progress' WHERE report_id = ?`).run(
        report.report_id
      );

      db.prepare(
        `INSERT INTO maintenance_updates (
           update_id, assignment_id, updated_by, update_type, remarks, updated_at
         ) VALUES (?, ?, ?, 'progress', ?, ?)`
      ).run(
        reworkUpdateId,
        completedAssignment.assignment_id,
        actor.user_id,
        `[Verification Returned by Authority] ${remarks}`,
        nowIso
      );

      db.prepare(
        `INSERT INTO report_history (
           history_id, report_id, changed_by, previous_status, new_status, remarks, changed_at
         ) VALUES (?, ?, ?, ?, 'in_progress', ?, ?)`
      ).run(
        historyId,
        report.report_id,
        actor.user_id,
        report.current_status,
        `[Returned for Rework by ${actor.full_name}] ${remarks}`,
        nowIso
      );

      dispatchWorkflowAlerts(db, {
        reportId: report.report_id,
        areaName: report.area_name,
        summary: `Authority returned ${report.report_id} (${report.area_name}) for additional maintenance work: ${remarks}`,
        alertType: 'high_priority',
        workflowEvent: 'rework_requested',
        dedupeKey: `rework:${completedAssignment.assignment_id}:${historyId}`,
        targetUserIds: [completedAssignment.assigned_to],
      });
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return getAuthorityReviewDetail(db, actor, report.report_id);
}
