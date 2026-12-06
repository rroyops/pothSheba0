import { Router } from 'express';
import {
  AUTHORITY_MUTATE_ROLES,
  AUTHORITY_REVIEW_INSPECT_ROLES,
  MAINTENANCE_QUEUE_ROLES,
} from '../../shared/workflow.ts';
import {
  createMaintenanceAssignmentHandler,
  getAuthorityReportDetailHandler,
  listAuthorityReportsHandler,
  listMaintenanceAssignmentsHandler,
  listMaintenanceTeamsHandler,
  submitMaintenanceUpdateHandler,
  updateAuthorityReportDetailsHandler,
  updateAuthorityReportStatusHandler,
  verifyAuthorityResolutionHandler,
} from '../controllers/maintenanceController.ts';
import {
  requireAuth,
  requireRoles,
  requireSameOriginOrHeader,
} from '../middleware/authMiddleware.ts';

export const maintenanceRouter = Router();

// Authority Review & Report Update (FR9, FR10, FR26)
maintenanceRouter.get(
  '/authority/reports',
  requireAuth,
  requireRoles(...AUTHORITY_REVIEW_INSPECT_ROLES),
  listAuthorityReportsHandler
);

maintenanceRouter.get(
  '/authority/reports/:reportId',
  requireAuth,
  requireRoles(...AUTHORITY_REVIEW_INSPECT_ROLES),
  getAuthorityReportDetailHandler
);

maintenanceRouter.patch(
  '/authority/reports/:reportId',
  requireAuth,
  requireRoles(...AUTHORITY_MUTATE_ROLES),
  requireSameOriginOrHeader,
  updateAuthorityReportDetailsHandler
);

maintenanceRouter.patch(
  '/authority/reports/:reportId/status',
  requireAuth,
  requireRoles(...AUTHORITY_MUTATE_ROLES),
  requireSameOriginOrHeader,
  updateAuthorityReportStatusHandler
);

maintenanceRouter.post(
  '/authority/reports/:reportId/verify-resolution',
  requireAuth,
  requireRoles(...AUTHORITY_MUTATE_ROLES),
  requireSameOriginOrHeader,
  verifyAuthorityResolutionHandler
);

// Maintenance Teams & Assignments (FR24, FR25, FR26)
maintenanceRouter.get(
  '/maintenance/teams',
  requireAuth,
  requireRoles(...AUTHORITY_MUTATE_ROLES),
  listMaintenanceTeamsHandler
);

maintenanceRouter.get(
  '/maintenance/assignments',
  requireAuth,
  requireRoles(...MAINTENANCE_QUEUE_ROLES),
  listMaintenanceAssignmentsHandler
);

maintenanceRouter.post(
  '/maintenance/assignments',
  requireAuth,
  requireRoles(...AUTHORITY_MUTATE_ROLES),
  requireSameOriginOrHeader,
  createMaintenanceAssignmentHandler
);

maintenanceRouter.post(
  '/maintenance/assignments/:assignmentId/updates',
  requireAuth,
  requireRoles('maintenance_team'),
  requireSameOriginOrHeader,
  submitMaintenanceUpdateHandler
);
