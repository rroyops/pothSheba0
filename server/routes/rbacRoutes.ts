import { Router, type Request, type Response } from 'express';
import { requireAuth, requireRoles } from '../middleware/authMiddleware.ts';

export const rbacRouter = Router();

function sendScopeConfirmation(scope: string) {
  return (req: Request, res: Response): void => {
    res.status(200).json({
      authorized: true,
      scope,
      user: req.authUser,
    });
  };
}

// Role-enforced scope endpoints aligned with all 6 SRS actors (FR3)
rbacRouter.get(
  '/rbac/citizen',
  requireAuth,
  requireRoles('citizen', 'municipal_authority', 'maintenance_team', 'traffic_safety', 'administrator'),
  sendScopeConfirmation('citizen_reporting')
);

rbacRouter.get(
  '/rbac/municipal-authority',
  requireAuth,
  requireRoles('municipal_authority', 'administrator'),
  sendScopeConfirmation('municipal_authority_review')
);

rbacRouter.get(
  '/rbac/maintenance-team',
  requireAuth,
  requireRoles('maintenance_team', 'municipal_authority', 'administrator'),
  sendScopeConfirmation('maintenance_field_operations')
);

rbacRouter.get(
  '/rbac/traffic-safety',
  requireAuth,
  requireRoles('traffic_safety', 'municipal_authority', 'administrator'),
  sendScopeConfirmation('traffic_safety_monitoring')
);

rbacRouter.get(
  '/rbac/iot-data-team',
  requireAuth,
  requireRoles('iot_data_team', 'municipal_authority', 'administrator'),
  sendScopeConfirmation('iot_data_ingestion')
);

rbacRouter.get(
  '/rbac/administrator',
  requireAuth,
  requireRoles('administrator'),
  sendScopeConfirmation('system_administration')
);
