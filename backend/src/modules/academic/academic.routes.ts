import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import {
  createDepartmentSchema,
  createSubjectSchema,
  facultyAssignmentSchema,
  listSubjectsQuerySchema,
  studentEnrollmentSchema,
  updateDepartmentSchema,
  updateSubjectSchema,
  upsertSystemSettingSchema,
} from '../../validators/academic.validator';
import { idParamSchema } from '../../validators/user.validator';
import {
  assignFacultyController,
  createDepartmentController,
  createSubjectController,
  enrollStudentController,
  getSubjectController,
  listDepartmentsController,
  listEnrollmentsController,
  listFacultyAssignmentsController,
  listSettingsController,
  listSubjectsController,
  unassignFacultyController,
  unenrollStudentController,
  updateDepartmentController,
  updateSubjectController,
  upsertSettingController,
} from './academic.controller';

export const departmentsRouter = Router();
departmentsRouter.use(authenticate);
departmentsRouter.get('/', listDepartmentsController);
departmentsRouter.post(
  '/',
  authorizeRoles(Role.ADMINISTRATOR),
  validate({ body: createDepartmentSchema }),
  createDepartmentController
);
departmentsRouter.patch(
  '/:id',
  authorizeRoles(Role.ADMINISTRATOR),
  validate({ params: idParamSchema, body: updateDepartmentSchema }),
  updateDepartmentController
);

export const subjectsRouter = Router();
subjectsRouter.use(authenticate);
subjectsRouter.get('/', validate({ query: listSubjectsQuerySchema }), listSubjectsController);
subjectsRouter.post(
  '/',
  authorizeRoles(Role.ADMINISTRATOR),
  validate({ body: createSubjectSchema }),
  createSubjectController
);
subjectsRouter.get('/:id', validate({ params: idParamSchema }), getSubjectController);
subjectsRouter.patch(
  '/:id',
  authorizeRoles(Role.ADMINISTRATOR),
  validate({ params: idParamSchema, body: updateSubjectSchema }),
  updateSubjectController
);

export const academicRelationsRouter = Router();
academicRelationsRouter.use(authenticate);

academicRelationsRouter.get(
  '/faculty-assignments',
  authorizeRoles(Role.ADMINISTRATOR, Role.FACULTY),
  listFacultyAssignmentsController
);
academicRelationsRouter.post(
  '/faculty-assignments',
  authorizeRoles(Role.ADMINISTRATOR),
  validate({ body: facultyAssignmentSchema }),
  assignFacultyController
);
academicRelationsRouter.delete(
  '/faculty-assignments/:facultyId/:subjectId',
  authorizeRoles(Role.ADMINISTRATOR),
  unassignFacultyController
);

academicRelationsRouter.get('/enrollments', listEnrollmentsController);
academicRelationsRouter.post(
  '/enrollments',
  authorizeRoles(Role.ADMINISTRATOR, Role.FACULTY),
  validate({ body: studentEnrollmentSchema }),
  enrollStudentController
);
academicRelationsRouter.delete(
  '/enrollments/:studentId/:subjectId',
  authorizeRoles(Role.ADMINISTRATOR),
  unenrollStudentController
);

academicRelationsRouter.get('/settings', authorizeRoles(Role.ADMINISTRATOR), listSettingsController);
academicRelationsRouter.put(
  '/settings',
  authorizeRoles(Role.ADMINISTRATOR),
  validate({ body: upsertSystemSettingSchema }),
  upsertSettingController
);
