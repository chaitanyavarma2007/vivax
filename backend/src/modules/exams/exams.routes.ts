import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import {
  createExamSchema,
  enrollExamStudentsSchema,
  listExamsQuerySchema,
  updateExamSchema,
} from '../../validators/exam.validator';
import { idParamSchema } from '../../validators/user.validator';
import { startExamController } from '../sessions/sessions.controller';
import {
  cancelExamController,
  closeExamController,
  createExamController,
  enrollExamStudentsController,
  getExamController,
  listExamsController,
  publishExamController,
  scheduleExamController,
  updateExamController,
} from './exams.controller';

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: listExamsQuerySchema }), listExamsController);
router.post(
  '/',
  authorizeRoles(Role.ADMINISTRATOR, Role.FACULTY),
  validate({ body: createExamSchema }),
  createExamController
);
router.get('/:id', validate({ params: idParamSchema }), getExamController);
router.patch(
  '/:id',
  authorizeRoles(Role.ADMINISTRATOR, Role.FACULTY),
  validate({ params: idParamSchema, body: updateExamSchema }),
  updateExamController
);
router.post(
  '/:id/enrollments',
  authorizeRoles(Role.ADMINISTRATOR, Role.FACULTY),
  validate({ params: idParamSchema, body: enrollExamStudentsSchema }),
  enrollExamStudentsController
);
router.post(
  '/:id/schedule',
  authorizeRoles(Role.ADMINISTRATOR, Role.FACULTY),
  validate({ params: idParamSchema }),
  scheduleExamController
);
router.post(
  '/:id/close',
  authorizeRoles(Role.ADMINISTRATOR, Role.FACULTY),
  validate({ params: idParamSchema }),
  closeExamController
);
router.post(
  '/:id/cancel',
  authorizeRoles(Role.ADMINISTRATOR, Role.FACULTY),
  validate({ params: idParamSchema }),
  cancelExamController
);
router.post(
  '/:id/publish',
  authorizeRoles(Role.ADMINISTRATOR, Role.FACULTY),
  validate({ params: idParamSchema }),
  publishExamController
);

// Student starts an examination session
router.post(
  '/:id/start',
  authorizeRoles(Role.STUDENT),
  validate({ params: idParamSchema }),
  startExamController
);

export default router;
