import { Role } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import { overrideScoreSchema, reviewSessionSchema } from '../../validators/evaluation.validator';
import { idParamSchema } from '../../validators/user.validator';
import {
  getSessionEvaluationController,
  listPendingReviewsController,
  overrideScoreController,
  reviewSessionController,
} from './evaluations.controller';

const router = Router();
const sessionIdParamSchema = z.object({ sessionId: z.string().uuid() });

router.use(authenticate);
router.use(authorizeRoles(Role.ADMINISTRATOR, Role.FACULTY));

router.get('/pending', listPendingReviewsController);
router.get(
  '/:sessionId',
  validate({ params: sessionIdParamSchema }),
  getSessionEvaluationController
);
router.post(
  '/:sessionId/review',
  validate({ params: sessionIdParamSchema, body: reviewSessionSchema }),
  reviewSessionController
);
router.patch(
  '/results/:id/score',
  validate({ params: idParamSchema, body: overrideScoreSchema }),
  overrideScoreController
);

export default router;
