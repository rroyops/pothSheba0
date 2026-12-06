import {
  ALL_REPORT_STATUSES,
  type ReportStatusValue,
  type SrsRoleValue,
} from './validation.ts';

export const ALL_ASSIGNMENT_STATUSES = [
  'pending',
  'accepted',
  'in_progress',
  'completed',
] as const;

export type AssignmentStatusValue = (typeof ALL_ASSIGNMENT_STATUSES)[number];

export const ALL_MAINTENANCE_UPDATE_TYPES = [
  'inspection',
  'progress',
  'resolution',
] as const;

export type MaintenanceUpdateTypeValue = (typeof ALL_MAINTENANCE_UPDATE_TYPES)[number];

export const ALL_RESOLUTION_DECISIONS = [
  'approve_resolved',
  'return_to_in_progress',
] as const;

export type ResolutionDecisionValue = (typeof ALL_RESOLUTION_DECISIONS)[number];

export const AUTHORITY_REVIEW_INSPECT_ROLES: SrsRoleValue[] = [
  'municipal_authority',
  'traffic_safety',
  'administrator',
];

export const AUTHORITY_MUTATE_ROLES: SrsRoleValue[] = [
  'municipal_authority',
  'administrator',
];

export const MAINTENANCE_QUEUE_ROLES: SrsRoleValue[] = [
  'maintenance_team',
  'municipal_authority',
  'administrator',
];

export const ANALYTICS_VIEW_ROLES: SrsRoleValue[] = [
  'municipal_authority',
  'traffic_safety',
  'administrator',
];

const ISO_DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDueDate(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!ISO_DATE_ONLY.test(trimmed)) return false;
  const parsed = Date.parse(`${trimmed}T00:00:00.000Z`);
  if (Number.isNaN(parsed)) return false;
  // Ensure calendar rollover didn't happen (e.g., 2026-02-31)
  return new Date(parsed).toISOString().slice(0, 10) === trimmed;
}

export interface WorkflowValidationIssue {
  field: string;
  code: string;
  message: string;
}

export function validateAssignmentInput(input: {
  report_id?: unknown;
  assigned_to?: unknown;
  due_date?: unknown;
}): { valid: boolean; issues: WorkflowValidationIssue[] } {
  const issues: WorkflowValidationIssue[] = [];
  const reportId = typeof input.report_id === 'string' ? input.report_id.trim() : '';
  const assignedTo = typeof input.assigned_to === 'string' ? input.assigned_to.trim() : '';

  if (!reportId || reportId.length < 3) {
    issues.push({
      field: 'report_id',
      code: 'INVALID_REPORT_ID',
      message: 'A valid report_id is required.',
    });
  }

  if (!assignedTo || assignedTo.length < 3) {
    issues.push({
      field: 'assigned_to',
      code: 'INVALID_ASSIGNEE',
      message: 'A valid Maintenance Team user ID is required.',
    });
  }

  if (!isValidDueDate(input.due_date)) {
    issues.push({
      field: 'due_date',
      code: 'INVALID_DUE_DATE',
      message: 'due_date must be a valid YYYY-MM-DD calendar date.',
    });
  }

  return { valid: issues.length === 0, issues };
}

export function validateMaintenanceUpdateInput(input: {
  update_type?: unknown;
  remarks?: unknown;
}): { valid: boolean; issues: WorkflowValidationIssue[] } {
  const issues: WorkflowValidationIssue[] = [];
  const updateType = typeof input.update_type === 'string' ? input.update_type.trim() : '';
  const remarks = typeof input.remarks === 'string' ? input.remarks.trim() : '';

  if (!ALL_MAINTENANCE_UPDATE_TYPES.includes(updateType as MaintenanceUpdateTypeValue)) {
    issues.push({
      field: 'update_type',
      code: 'INVALID_UPDATE_TYPE',
      message: 'update_type must be inspection, progress, or resolution.',
    });
  }

  if (remarks.length < 3 || remarks.length > 500) {
    issues.push({
      field: 'remarks',
      code: 'INVALID_REMARKS',
      message: 'Maintenance remarks must be between 3 and 500 characters.',
    });
  }

  return { valid: issues.length === 0, issues };
}

export function validateAuthorityReportUpdateInput(input: {
  title?: unknown;
  description?: unknown;
  category_id?: unknown;
  address?: unknown;
  area_name?: unknown;
  remarks?: unknown;
}): { valid: boolean; issues: WorkflowValidationIssue[] } {
  const issues: WorkflowValidationIssue[] = [];
  const remarks = typeof input.remarks === 'string' ? input.remarks.trim() : '';

  if (remarks.length < 3 || remarks.length > 500) {
    issues.push({
      field: 'remarks',
      code: 'INVALID_REMARKS',
      message: 'Update reason / remarks must be between 3 and 500 characters.',
    });
  }

  if (input.title !== undefined) {
    const title = typeof input.title === 'string' ? input.title.trim() : '';
    if (title.length < 5 || title.length > 160) {
      issues.push({
        field: 'title',
        code: 'INVALID_TITLE_LENGTH',
        message: 'Title must be between 5 and 160 characters.',
      });
    }
  }

  if (input.description !== undefined) {
    const description = typeof input.description === 'string' ? input.description.trim() : '';
    if (description.length < 10 || description.length > 2000) {
      issues.push({
        field: 'description',
        code: 'INVALID_DESCRIPTION_LENGTH',
        message: 'Description must be between 10 and 2000 characters.',
      });
    }
  }

  if (input.category_id !== undefined) {
    const catId = typeof input.category_id === 'string' ? input.category_id.trim() : '';
    if (!catId || !/^[a-zA-Z0-9_-]{3,64}$/.test(catId)) {
      issues.push({
        field: 'category_id',
        code: 'INVALID_CATEGORY_ID',
        message: 'Valid category_id is required.',
      });
    }
  }

  if (input.address !== undefined) {
    const address = typeof input.address === 'string' ? input.address.trim() : '';
    if (address.length < 3 || address.length > 250) {
      issues.push({
        field: 'address',
        code: 'INVALID_ADDRESS',
        message: 'Address must be between 3 and 250 characters.',
      });
    }
  }

  if (input.area_name !== undefined) {
    const areaName = typeof input.area_name === 'string' ? input.area_name.trim() : '';
    if (areaName.length < 2 || areaName.length > 120) {
      issues.push({
        field: 'area_name',
        code: 'INVALID_AREA_NAME',
        message: 'Area name must be between 2 and 120 characters.',
      });
    }
  }

  return { valid: issues.length === 0, issues };
}

export function getNextAssignmentStatus(
  currentStatus: AssignmentStatusValue,
  updateType: MaintenanceUpdateTypeValue
): AssignmentStatusValue {
  switch (updateType) {
    case 'inspection':
      return currentStatus === 'pending' ? 'accepted' : currentStatus;
    case 'progress':
      return currentStatus === 'completed' ? 'completed' : 'in_progress';
    case 'resolution':
      return 'completed';
  }
}

export function isReportStatusTransitionPermitted(params: {
  currentStatus: ReportStatusValue;
  nextStatus: ReportStatusValue;
  hasCompletedAssignment: boolean;
}): { allowed: boolean; code?: string; message?: string } {
  const { currentStatus, nextStatus, hasCompletedAssignment } = params;

  if (!ALL_REPORT_STATUSES.includes(nextStatus)) {
    return {
      allowed: false,
      code: 'INVALID_STATUS',
      message: 'Invalid target report status.',
    };
  }

  // Per SRS FR26: marking resolved requires a completed maintenance assignment & verification
  if (nextStatus === 'resolved' && !hasCompletedAssignment) {
    return {
      allowed: false,
      code: 'COMPLETION_VERIFICATION_REQUIRED',
      message:
        'A report can only be marked resolved after a Maintenance Team submits a completion request and an authority verifies it.',
    };
  }

  // Resolved or rejected terminal reports cannot revert to submitted directly
  if (
    (currentStatus === 'resolved' || currentStatus === 'rejected') &&
    nextStatus === 'submitted'
  ) {
    return {
      allowed: false,
      code: 'INVALID_STATUS_TRANSITION',
      message: 'Closed reports cannot revert directly to submitted.',
    };
  }

  return { allowed: true };
}
