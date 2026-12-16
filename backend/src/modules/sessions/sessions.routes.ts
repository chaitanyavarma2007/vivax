import { Role } from '@prisma/client';
import { Router } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../../config/env';
import { authenticate, authorizeRoles } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import { ApiError } from '../../utils/ApiError';
import { saveAnswerSchema, sessionQuestionParamsSchema } from '../../validators/session.validator';
import { idParamSchema } from '../../validators/user.validator';
import {
  getRecordingController,
  getSessionController,
  getSessionStatusController,
  listActiveSessionsController,
  listExamSessionsController,
  listStudentHistoryController,
  saveAnswerController,
  submitSessionController,
  uploadRecordingController,
} from './sessions.controller';

const uploadDir = path.resolve(env.UPLOAD_DIR);
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp4',
  'audio/x-m4a',
]);

const MIME_TO_EXT: Record<string, string> = {
  'audio/webm': '.webm',
  'audio/ogg': '.ogg',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/mpeg': '.mp3',
  'audio/mp4': '.m4a',
  'audio/x-m4a': '.m4a',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = MIME_TO_EXT[file.mimetype] || '.webm';
    cb(null, `${uuidv4()}${ext}`);
  },
});

const recordingUpload = multer({
  storage,
  limits: { fileSize: env.MAX_RECORDING_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_AUDIO_MIMES.has(file.mimetype)) {
      return cb(new ApiError(400, 'INVALID_AUDIO_FORMAT', `Unsupported audio MIME type: ${file.mimetype}`));
    }
    cb(null, true);
  },
});

const router = Router();
router.use(authenticate);

router.get('/history', authorizeRoles(Role.STUDENT), listStudentHistoryController);
router.get(
  '/active',
  authorizeRoles(Role.ADMINISTRATOR, Role.FACULTY),
  listActiveSessionsController
);
router.get(
  '/exam/:id',
  authorizeRoles(Role.ADMINISTRATOR, Role.FACULTY),
  validate({ params: idParamSchema }),
  listExamSessionsController
);
router.get('/:id', validate({ params: idParamSchema }), getSessionController);
router.get('/:id/status', validate({ params: idParamSchema }), getSessionStatusController);
router.put(
  '/:id/answers/:questionId',
  authorizeRoles(Role.STUDENT),
  validate({ params: sessionQuestionParamsSchema, body: saveAnswerSchema }),
  saveAnswerController
);
router.post(
  '/:id/recordings',
  authorizeRoles(Role.STUDENT),
  validate({ params: idParamSchema }),
  recordingUpload.single('audio'),
  uploadRecordingController
);
router.get(
  '/:id/recordings/:questionId',
  validate({ params: sessionQuestionParamsSchema }),
  getRecordingController
);
router.post(
  '/:id/submit',
  authorizeRoles(Role.STUDENT),
  validate({ params: idParamSchema }),
  submitSessionController
);

export default router;
