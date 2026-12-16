import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import { idParamSchema } from '../../validators/user.validator';
import {
  exportExamReportController,
  getDashboardReportController,
  getExamReportController,
  getStudentReportController,
} from './reports.controller';

const router = Router();

router.use(authenticate);

router.get('/dashboard', getDashboardReportController);
router.get('/student/:id', validate({ params: idParamSchema }), getStudentReportController);
router.get(
  '/exam/:id',
  authorizeRoles(Role.ADMINISTRATOR, Role.FACULTY),
  validate({ params: idParamSchema }),
  getExamReportController
);
router.get(
  '/exam/:id/export',
  authorizeRoles(Role.ADMINISTRATOR, Role.FACULTY),
  validate({ params: idParamSchema }),
  exportExamReportController
);

export default router;
