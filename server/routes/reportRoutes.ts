import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import {
  attachEvidenceHandler,
  createReportHandler,
  downloadEvidenceHandler,
  getReportByIdHandler,
  listCategoriesHandler,
  listReportsHandler,
  updateReportStatusHandler,
} from '../controllers/reportController.ts';
import {
  requireAuth,
  requireRoles,
  requireSameOriginOrHeader,
} from '../middleware/authMiddleware.ts';
import {
  REPORT_SUBMITTER_ROLES,
  STATUS_UPDATE_ROLES,
} from '../services/reportService.ts';
import {
  MAX_EVIDENCE_FILES_PER_REPORT,
  MAX_EVIDENCE_SIZE_BYTES,
} from '../validation/validators.ts';

export const reportRouter = Router();

const evidenceUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_EVIDENCE_SIZE_BYTES,
    files: MAX_EVIDENCE_FILES_PER_REPORT,
  },
});

function handleMultipartEvidence(req: Request, res: Response, next: NextFunction): void {
  evidenceUpload.array('evidence', MAX_EVIDENCE_FILES_PER_REPORT)(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({
          error: `Each evidence file must be ${MAX_EVIDENCE_SIZE_BYTES / (1024 * 1024)} MB or smaller.`,
          code: 'INVALID_FILE_SIZE',
        });
        return;
      }
      if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
        res.status(400).json({
          error: `At most ${MAX_EVIDENCE_FILES_PER_REPORT} evidence files may be uploaded per request.`,
          code: 'TOO_MANY_EVIDENCE_FILES',
        });
        return;
      }
      res.status(400).json({ error: err.message, code: 'UPLOAD_ERROR' });
      return;
    }
    next(err);
  });
}

reportRouter.get('/categories', listCategoriesHandler);

reportRouter.get(
  '/reports',
  requireAuth,
  requireRoles(...REPORT_SUBMITTER_ROLES),
  listReportsHandler
);

reportRouter.post(
  '/reports',
  requireAuth,
  requireRoles(...REPORT_SUBMITTER_ROLES),
  requireSameOriginOrHeader,
  handleMultipartEvidence,
  createReportHandler
);

reportRouter.get(
  '/reports/:reportId',
  requireAuth,
  requireRoles(...REPORT_SUBMITTER_ROLES),
  getReportByIdHandler
);

reportRouter.post(
  '/reports/:reportId/evidence',
  requireAuth,
  requireRoles(...REPORT_SUBMITTER_ROLES),
  requireSameOriginOrHeader,
  handleMultipartEvidence,
  attachEvidenceHandler
);

reportRouter.get(
  '/reports/:reportId/evidence/:evidenceId',
  requireAuth,
  requireRoles(...REPORT_SUBMITTER_ROLES),
  downloadEvidenceHandler
);

reportRouter.patch(
  '/reports/:reportId/status',
  requireAuth,
  requireRoles(...STATUS_UPDATE_ROLES),
  requireSameOriginOrHeader,
  updateReportStatusHandler
);
