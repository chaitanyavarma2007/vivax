import { Role } from '@prisma/client';
import { Router } from 'express';
import multer from 'multer';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import {
  createQuestionSchema,
  importQuestionsJsonSchema,
  listQuestionsQuerySchema,
  updateQuestionSchema,
} from '../../validators/question.validator';
import { idParamSchema } from '../../validators/user.validator';
import {
  createQuestionController,
  deleteQuestionController,
  getQuestionController,
  importQuestionsController,
  listQuestionsController,
  updateQuestionController,
} from './questions.controller';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
});

router.use(authenticate);
router.use(authorizeRoles(Role.ADMINISTRATOR, Role.FACULTY));

router.get('/', validate({ query: listQuestionsQuerySchema }), listQuestionsController);
router.post('/', validate({ body: createQuestionSchema }), createQuestionController);
router.post(
  '/import',
  upload.single('file'),
  (req, res, next) => {
    if (req.file) {
      return next();
    }
    return validate({ body: importQuestionsJsonSchema })(req, res, next);
  },
  importQuestionsController
);
router.get('/:id', validate({ params: idParamSchema }), getQuestionController);
router.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateQuestionSchema }),
  updateQuestionController
);
router.delete('/:id', validate({ params: idParamSchema }), deleteQuestionController);

export default router;
