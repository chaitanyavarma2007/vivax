import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import {
  createUserSchema,
  idParamSchema,
  listUsersQuerySchema,
  updateUserSchema,
} from '../../validators/user.validator';
import {
  createUserController,
  getUserController,
  listUsersController,
  updateUserController,
} from './users.controller';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  authorizeRoles(Role.ADMINISTRATOR),
  validate({ query: listUsersQuerySchema }),
  listUsersController
);

router.post(
  '/',
  authorizeRoles(Role.ADMINISTRATOR),
  validate({ body: createUserSchema }),
  createUserController
);

router.get('/:id', validate({ params: idParamSchema }), getUserController);

router.patch(
  '/:id',
  authorizeRoles(Role.ADMINISTRATOR),
  validate({ params: idParamSchema, body: updateUserSchema }),
  updateUserController
);

export default router;
