import crypto from 'node:crypto';
import fs from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import { getBilingualCategoryMeta } from '../../shared/categories.ts';
import type { BilingualText } from '../../src/types/domain.ts';
import {
  deleteStoredFilesQuietly,
  resolveEvidenceFilePath,
  saveValidatedEvidenceFile,
  validateEvidenceBuffer,
} from '../security/uploadStorage.ts';
import {
  ALL_REPORT_STATUSES,
  MAX_EVIDENCE_FILES_PER_REPORT,
  validateReportPayload,
  type ReportStatusValue,
  type SrsRoleValue,
} from '../validation/validators.ts';
import type { PublicUserAccount } from './authService.ts';
import {
  dispatchAlertsForReport,
  dispatchWorkflowAlerts,
  type AlertTypeValue,
} from './alertService.ts';
import { isReportStatusTransitionPermitted } from '../../shared/workflow.ts';

export class ReportServiceError extends Error {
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

export interface UploadedEvidenceInput {
  mimetype: string;
  buffer: Buffer;
}

export interface CategoryRecordDto {
  category_id: string;
  category_name: BilingualText;
  description: BilingualText;
}

export interface ReportSummaryDto {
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
    user_id: string;
    full_name: string;
    role: SrsRoleValue;
  };
  evidence_count: number;
}

export interface SupportingEvidenceDto {
  evidence_id: string;
  report_id: string;
  uploaded_by: string;
  file_type: string;
  uploaded_at: string;
}

export interface ReportHistoryDto {
  history_id: string;
  report_id: string;
  changed_by: string;
  changed_by_name: string;
  changed_by_role: SrsRoleValue;
  previous_status: ReportStatusValue | null;
  new_status: ReportStatusValue;
  remarks: string;
  changed_at: string;
}

export interface ReportDetailDto extends ReportSummaryDto {
  evidence: SupportingEvidenceDto[];
  history: ReportHistoryDto[];
}

export const REPORT_SUBMITTER_ROLES: SrsRoleValue[] = [
  'citizen',
  'municipal_authority',
  'maintenance_team',
  'traffic_safety',
  'administrator',
];

export const ALL_REPORTS_OVERSIGHT_ROLES: SrsRoleValue[] = [
  'municipal_authority',
  'traffic_safety',
  'administrator',
];

export const STATUS_UPDATE_ROLES: SrsRoleValue[] = ['municipal_authority', 'administrator'];

function escapeSqlLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, '\\$&');
}

function generateUniqueReportId(db: DatabaseSync, isoTimestamp: string): string {
  const year = isoTimestamp.slice(0, 4);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const candidate = `PS-${year}-${suffix}`;
    const existing = db
      .prepare(`SELECT 1 AS ok FROM problem_reports WHERE report_id = ?`)
      .get(candidate) as { ok: number } | undefined;
    if (!existing) {
      return candidate;
    }
  }
  return `PS-${year}-${crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`;
}

function categoryRowToDto(row: {
  category_id: string;
  category_name: string;
  description: string;
}): CategoryRecordDto {
  const meta = getBilingualCategoryMeta(row.category_id);
  return {
    category_id: row.category_id,
    category_name: meta?.category_name ?? { bn: row.category_name, en: row.category_name },
    description: meta?.description ?? { bn: row.description, en: row.description },
  };
}

export function listCategories(db: DatabaseSync): CategoryRecordDto[] {
  const rows = db
    .prepare(`SELECT category_id, category_name, description FROM categories ORDER BY category_id ASC`)
    .all() as Array<{ category_id: string; category_name: string; description: string }>;
  return rows.map(categoryRowToDto);
}

function validateEvidenceBatch(files: UploadedEvidenceInput[]): void {
  if (files.length > MAX_EVIDENCE_FILES_PER_REPORT) {
    throw new ReportServiceError(
      400,
      'TOO_MANY_EVIDENCE_FILES',
      `At most ${MAX_EVIDENCE_FILES_PER_REPORT} supporting evidence files may be attached per report.`
    );
  }

  for (const file of files) {
    const check = validateEvidenceBuffer(file.mimetype, file.buffer);
    if (!check.valid) {
      throw new ReportServiceError(
        400,
        check.code ?? 'INVALID_EVIDENCE',
        check.message ?? 'Invalid supporting evidence file.'
      );
    }
  }
}

export function createReportWithEvidence(
  db: DatabaseSync,
  uploadsDir: string,
  actor: PublicUserAccount,
  input: {
    title: unknown;
    description: unknown;
    category_id: unknown;
    latitude: unknown;
    longitude: unknown;
    address: unknown;
    area_name: unknown;
  },
  files: UploadedEvidenceInput[]
): ReportDetailDto {
  if (!REPORT_SUBMITTER_ROLES.includes(actor.role)) {
    throw new ReportServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Your role is not authorized to submit problem reports.'
    );
  }

  const latNum =
    typeof input.latitude === 'number'
      ? input.latitude
      : typeof input.latitude === 'string' && input.latitude.trim() !== ''
        ? Number(input.latitude)
        : Number.NaN;
  const lngNum =
    typeof input.longitude === 'number'
      ? input.longitude
      : typeof input.longitude === 'string' && input.longitude.trim() !== ''
        ? Number(input.longitude)
        : Number.NaN;

  const validation = validateReportPayload({
    title: typeof input.title === 'string' ? input.title : '',
    description: typeof input.description === 'string' ? input.description : '',
    category_id: typeof input.category_id === 'string' ? input.category_id : '',
    latitude: latNum,
    longitude: lngNum,
    address: typeof input.address === 'string' ? input.address : '',
    area_name: typeof input.area_name === 'string' ? input.area_name : '',
  });

  if (!validation.valid) {
    throw new ReportServiceError(400, 'VALIDATION_ERROR', 'Report validation failed.', validation.issues);
  }

  validateEvidenceBatch(files);

  const categoryId = String(input.category_id).trim();
  const categoryRow = db
    .prepare(`SELECT category_id, category_name, description FROM categories WHERE category_id = ?`)
    .get(categoryId) as { category_id: string; category_name: string; description: string } | undefined;

  if (!categoryRow) {
    throw new ReportServiceError(400, 'UNKNOWN_CATEGORY_ID', 'Selected category does not exist.');
  }

  const title = String(input.title).trim();
  const description = String(input.description).trim();
  const address = String(input.address).trim();
  const areaName = String(input.area_name).trim();
  const submittedAt = new Date().toISOString();
  const locationId = `loc_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const historyId = `hist_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;

  const writtenFiles: string[] = [];

  db.exec('BEGIN IMMEDIATE;');
  try {
    const reportId = generateUniqueReportId(db, submittedAt);

    db.prepare(
      `INSERT INTO location_data (location_id, latitude, longitude, address, area_name)
       VALUES (?, ?, ?, ?, ?)`
    ).run(locationId, latNum, lngNum, address, areaName);

    db.prepare(
      `INSERT INTO problem_reports (
         report_id, user_id, category_id, location_id, title, description, current_status, submitted_at
       ) VALUES (?, ?, ?, ?, ?, ?, 'submitted', ?)`
    ).run(reportId, actor.user_id, categoryId, locationId, title, description, submittedAt);

    db.prepare(
      `INSERT INTO report_history (
         history_id, report_id, changed_by, previous_status, new_status, remarks, changed_at
       ) VALUES (?, ?, ?, NULL, 'submitted', ?, ?)`
    ).run(
      historyId,
      reportId,
      actor.user_id,
      `Report submitted (${actor.role})`,
      submittedAt
    );

    const evidenceItems: SupportingEvidenceDto[] = [];
    for (const file of files) {
      const safeFileName = saveValidatedEvidenceFile(uploadsDir, file.mimetype, file.buffer);
      writtenFiles.push(safeFileName);
      const evidenceId = `ev_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      const uploadedAt = new Date().toISOString();

      db.prepare(
        `INSERT INTO supporting_evidence (
           evidence_id, report_id, uploaded_by, file_path, file_type, uploaded_at
         ) VALUES (?, ?, ?, ?, ?, ?)`
      ).run(evidenceId, reportId, actor.user_id, safeFileName, file.mimetype.trim().toLowerCase(), uploadedAt);

      evidenceItems.push({
        evidence_id: evidenceId,
        report_id: reportId,
        uploaded_by: actor.user_id,
        file_type: file.mimetype.trim().toLowerCase(),
        uploaded_at: uploadedAt,
      });
    }

    const alertTypes: AlertTypeValue[] = ['new_issue'];
    if (categoryId === 'cat_waterlogging') {
      alertTypes.push('waterlogging_warning');
    } else if (categoryId === 'cat_hazard') {
      alertTypes.push('hazard_zone');
    }
    dispatchAlertsForReport(db, {
      reportId,
      areaName,
      title,
      alertTypes,
    });

    db.exec('COMMIT;');

    const catDto = categoryRowToDto(categoryRow);
    return {
      report_id: reportId,
      title,
      description,
      category_id: categoryId,
      category_name: catDto.category_name,
      current_status: 'submitted',
      submitted_at: submittedAt,
      location: {
        location_id: locationId,
        latitude: latNum,
        longitude: lngNum,
        address,
        area_name: areaName,
      },
      reporter: {
        user_id: actor.user_id,
        full_name: actor.full_name,
        role: actor.role,
      },
      evidence_count: evidenceItems.length,
      evidence: evidenceItems,
      history: [
        {
          history_id: historyId,
          report_id: reportId,
          changed_by: actor.user_id,
          changed_by_name: actor.full_name,
          changed_by_role: actor.role,
          previous_status: null,
          new_status: 'submitted',
          remarks: `Report submitted (${actor.role})`,
          changed_at: submittedAt,
        },
      ],
    };
  } catch (err) {
    db.exec('ROLLBACK;');
    deleteStoredFilesQuietly(uploadsDir, writtenFiles);
    throw err;
  }
}

interface RawReportJoinRow {
  report_id: string;
  user_id: string;
  category_id: string;
  location_id: string;
  title: string;
  description: string;
  current_status: ReportStatusValue;
  submitted_at: string;
  latitude: number;
  longitude: number;
  address: string;
  area_name: string;
  category_name: string;
  category_description: string;
  reporter_name: string;
  reporter_role: SrsRoleValue;
  evidence_count: number;
}

function mapRawReportSummary(row: RawReportJoinRow): ReportSummaryDto {
  const catDto = categoryRowToDto({
    category_id: row.category_id,
    category_name: row.category_name,
    description: row.category_description,
  });

  return {
    report_id: row.report_id,
    title: row.title,
    description: row.description,
    category_id: row.category_id,
    category_name: catDto.category_name,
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
      user_id: row.user_id,
      full_name: row.reporter_name,
      role: row.reporter_role,
    },
    evidence_count: row.evidence_count,
  };
}

function canTrackAnyReport(role: SrsRoleValue): boolean {
  return ALL_REPORTS_OVERSIGHT_ROLES.includes(role);
}

function canTrackOwnReports(role: SrsRoleValue): boolean {
  return REPORT_SUBMITTER_ROLES.includes(role);
}

export function listAccessibleReports(
  db: DatabaseSync,
  actor: PublicUserAccount,
  searchQuery?: string
): ReportSummaryDto[] {
  if (!canTrackOwnReports(actor.role)) {
    throw new ReportServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Your role is not authorized to access issue tracking.'
    );
  }

  const trimmed = (searchQuery ?? '').trim();
  const conditions: string[] = [];
  const params: Array<string> = [];

  if (!canTrackAnyReport(actor.role)) {
    if (actor.role === 'maintenance_team') {
      conditions.push(
        '(r.user_id = ? OR EXISTS (SELECT 1 FROM maintenance_assignments ma WHERE ma.report_id = r.report_id AND ma.assigned_to = ?))'
      );
      params.push(actor.user_id, actor.user_id);
    } else {
      conditions.push('r.user_id = ?');
      params.push(actor.user_id);
    }
  }

  if (trimmed.length > 0) {
    const likeTerm = `%${escapeSqlLikePattern(trimmed)}%`;
    conditions.push(
      "(upper(r.report_id) LIKE upper(?) ESCAPE '\\' OR lower(r.title) LIKE lower(?) ESCAPE '\\' OR lower(l.area_name) LIKE lower(?) ESCAPE '\\')"
    );
    params.push(likeTerm, likeTerm, likeTerm);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const rows = db
    .prepare(
      `SELECT
         r.report_id,
         r.user_id,
         r.category_id,
         r.location_id,
         r.title,
         r.description,
         r.current_status,
         r.submitted_at,
         l.latitude,
         l.longitude,
         l.address,
         l.area_name,
         c.category_name,
         c.description AS category_description,
         u.full_name AS reporter_name,
         u.role AS reporter_role,
         (SELECT COUNT(*) FROM supporting_evidence se WHERE se.report_id = r.report_id) AS evidence_count
       FROM problem_reports r
       JOIN location_data l ON l.location_id = r.location_id
       JOIN categories c ON c.category_id = r.category_id
       JOIN user_accounts u ON u.user_id = r.user_id
       ${whereClause}
       ORDER BY r.submitted_at DESC`
    )
    .all(...params) as unknown as RawReportJoinRow[];

  return rows.map(mapRawReportSummary);
}

export function getReportDetailById(
  db: DatabaseSync,
  actor: PublicUserAccount,
  reportIdRaw: string
): ReportDetailDto {
  if (!canTrackOwnReports(actor.role)) {
    throw new ReportServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Your role is not authorized to track problem reports.'
    );
  }

  const reportId = reportIdRaw.trim();
  if (!reportId) {
    throw new ReportServiceError(400, 'INVALID_REPORT_ID', 'Report ID is required.');
  }

  const row = db
    .prepare(
      `SELECT
         r.report_id,
         r.user_id,
         r.category_id,
         r.location_id,
         r.title,
         r.description,
         r.current_status,
         r.submitted_at,
         l.latitude,
         l.longitude,
         l.address,
         l.area_name,
         c.category_name,
         c.description AS category_description,
         u.full_name AS reporter_name,
         u.role AS reporter_role,
         (SELECT COUNT(*) FROM supporting_evidence se WHERE se.report_id = r.report_id) AS evidence_count
       FROM problem_reports r
       JOIN location_data l ON l.location_id = r.location_id
       JOIN categories c ON c.category_id = r.category_id
       JOIN user_accounts u ON u.user_id = r.user_id
       WHERE upper(r.report_id) = upper(?)`
    )
    .get(reportId) as RawReportJoinRow | undefined;

  if (!row) {
    throw new ReportServiceError(404, 'REPORT_NOT_FOUND', 'No report found with that Report ID.');
  }

  if (!canTrackAnyReport(actor.role) && row.user_id !== actor.user_id) {
    const isAssignedMaintenance =
      actor.role === 'maintenance_team' &&
      Boolean(
        db
          .prepare(
            `SELECT 1 AS ok FROM maintenance_assignments WHERE report_id = ? AND assigned_to = ? LIMIT 1`
          )
          .get(row.report_id, actor.user_id)
      );
    if (!isAssignedMaintenance) {
      throw new ReportServiceError(
        403,
        'REPORT_ACCESS_DENIED',
        'You can only view status history for reports submitted from or assigned to your own account.'
      );
    }
  }

  const evidence = db
    .prepare(
      `SELECT evidence_id, report_id, uploaded_by, file_type, uploaded_at
       FROM supporting_evidence
       WHERE report_id = ?
       ORDER BY uploaded_at ASC, rowid ASC`
    )
    .all(row.report_id) as unknown as SupportingEvidenceDto[];

  const history = db
    .prepare(
      `SELECT
         h.history_id,
         h.report_id,
         h.changed_by,
         u.full_name AS changed_by_name,
         u.role AS changed_by_role,
         h.previous_status,
         h.new_status,
         h.remarks,
         h.changed_at
       FROM report_history h
       JOIN user_accounts u ON u.user_id = h.changed_by
       WHERE h.report_id = ?
       ORDER BY h.changed_at ASC, h.rowid ASC`
    )
    .all(row.report_id) as unknown as ReportHistoryDto[];

  return {
    ...mapRawReportSummary(row),
    evidence,
    history,
  };
}

export function attachEvidenceToReport(
  db: DatabaseSync,
  uploadsDir: string,
  actor: PublicUserAccount,
  reportIdRaw: string,
  files: UploadedEvidenceInput[]
): SupportingEvidenceDto[] {
  if (!REPORT_SUBMITTER_ROLES.includes(actor.role)) {
    throw new ReportServiceError(403, 'FORBIDDEN_ROLE', 'Not authorized to upload evidence.');
  }
  if (files.length === 0) {
    throw new ReportServiceError(400, 'NO_FILES_PROVIDED', 'Attach at least one evidence file.');
  }

  const detail = getReportDetailById(db, actor, reportIdRaw);
  if (actor.role === 'traffic_safety' && detail.reporter.user_id !== actor.user_id) {
    throw new ReportServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Traffic & Safety Authority has read-only oversight on other users’ reports and cannot attach evidence.'
    );
  }
  const existingCount = detail.evidence.length;
  if (existingCount + files.length > MAX_EVIDENCE_FILES_PER_REPORT) {
    throw new ReportServiceError(
      400,
      'TOO_MANY_EVIDENCE_FILES',
      `Reports allow at most ${MAX_EVIDENCE_FILES_PER_REPORT} supporting evidence files total.`
    );
  }

  validateEvidenceBatch(files);

  const writtenFiles: string[] = [];
  const inserted: SupportingEvidenceDto[] = [];

  db.exec('BEGIN IMMEDIATE;');
  try {
    for (const file of files) {
      const safeFileName = saveValidatedEvidenceFile(uploadsDir, file.mimetype, file.buffer);
      writtenFiles.push(safeFileName);
      const evidenceId = `ev_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      const uploadedAt = new Date().toISOString();

      db.prepare(
        `INSERT INTO supporting_evidence (
           evidence_id, report_id, uploaded_by, file_path, file_type, uploaded_at
         ) VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        evidenceId,
        detail.report_id,
        actor.user_id,
        safeFileName,
        file.mimetype.trim().toLowerCase(),
        uploadedAt
      );

      inserted.push({
        evidence_id: evidenceId,
        report_id: detail.report_id,
        uploaded_by: actor.user_id,
        file_type: file.mimetype.trim().toLowerCase(),
        uploaded_at: uploadedAt,
      });
    }
    db.exec('COMMIT;');
    return inserted;
  } catch (err) {
    db.exec('ROLLBACK;');
    deleteStoredFilesQuietly(uploadsDir, writtenFiles);
    throw err;
  }
}

export function getAuthorizedEvidenceFile(
  db: DatabaseSync,
  uploadsDir: string,
  actor: PublicUserAccount,
  reportIdRaw: string,
  evidenceIdRaw: string
): { absolutePath: string; mimeType: string; downloadName: string } {
  const detail = getReportDetailById(db, actor, reportIdRaw);
  const evidenceId = evidenceIdRaw.trim();
  const row = db
    .prepare(
      `SELECT evidence_id, file_path, file_type
       FROM supporting_evidence
       WHERE evidence_id = ? AND report_id = ?`
    )
    .get(evidenceId, detail.report_id) as
    | { evidence_id: string; file_path: string; file_type: string }
    | undefined;

  if (!row) {
    throw new ReportServiceError(404, 'EVIDENCE_NOT_FOUND', 'Supporting evidence record not found.');
  }

  const absolutePath = resolveEvidenceFilePath(uploadsDir, row.file_path);
  if (!fs.existsSync(absolutePath)) {
    throw new ReportServiceError(404, 'EVIDENCE_FILE_MISSING', 'Evidence file is unavailable.');
  }

  return {
    absolutePath,
    mimeType: row.file_type,
    downloadName: row.file_path,
  };
}

export function recordReportStatusChange(
  db: DatabaseSync,
  actor: PublicUserAccount,
  reportIdRaw: string,
  nextStatusRaw: unknown,
  remarksRaw: unknown
): ReportDetailDto {
  if (!STATUS_UPDATE_ROLES.includes(actor.role)) {
    throw new ReportServiceError(
      403,
      'FORBIDDEN_ROLE',
      'Only Municipal Authority or Administrator may record report status transitions.'
    );
  }

  if (
    typeof nextStatusRaw !== 'string' ||
    !ALL_REPORT_STATUSES.includes(nextStatusRaw as ReportStatusValue)
  ) {
    throw new ReportServiceError(400, 'INVALID_STATUS', 'Invalid target report status.');
  }

  const remarks = typeof remarksRaw === 'string' ? remarksRaw.trim() : '';
  if (remarks.length < 3 || remarks.length > 500) {
    throw new ReportServiceError(
      400,
      'INVALID_REMARKS',
      'Status change remarks must be between 3 and 500 characters.'
    );
  }

  const reportId = reportIdRaw.trim();
  const existing = db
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

  if (!existing) {
    throw new ReportServiceError(404, 'REPORT_NOT_FOUND', 'No report found with that Report ID.');
  }

  const nextStatus = nextStatusRaw as ReportStatusValue;
  const completedAssignmentRow = db
    .prepare(
      `SELECT assignment_id FROM maintenance_assignments
       WHERE report_id = ? AND assignment_status = 'completed'
       LIMIT 1`
    )
    .get(existing.report_id) as { assignment_id: string } | undefined;

  const transitionCheck = isReportStatusTransitionPermitted({
    currentStatus: existing.current_status,
    nextStatus,
    hasCompletedAssignment: Boolean(completedAssignmentRow),
  });
  if (!transitionCheck.allowed) {
    throw new ReportServiceError(
      409,
      transitionCheck.code ?? 'INVALID_STATUS_TRANSITION',
      transitionCheck.message ?? 'Status transition is not permitted.'
    );
  }

  const changedAt = new Date().toISOString();
  const historyId = `hist_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(`UPDATE problem_reports SET current_status = ? WHERE report_id = ?`).run(
      nextStatus,
      existing.report_id
    );

    db.prepare(
      `INSERT INTO report_history (
         history_id, report_id, changed_by, previous_status, new_status, remarks, changed_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(historyId, existing.report_id, actor.user_id, existing.current_status, nextStatus, remarks, changedAt);

    dispatchWorkflowAlerts(db, {
      reportId: existing.report_id,
      areaName: existing.area_name,
      summary: `Authority updated ${existing.report_id} status to ${nextStatus}: ${remarks}`,
      alertType: nextStatus === 'resolved' ? 'new_issue' : 'high_priority',
      workflowEvent: nextStatus === 'resolved' ? 'report_resolved' : 'authority_status_update',
      dedupeKey: `status:${existing.report_id}:${historyId}`,
      targetRoles: ['municipal_authority', 'traffic_safety', 'administrator'],
    });

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return getReportDetailById(db, actor, existing.report_id);
}
