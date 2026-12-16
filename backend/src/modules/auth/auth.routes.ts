import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { verifyCsrfCookie } from '../../middleware/csrf.middleware';
import { loginRateLimiter } from '../../middleware/rateLimiter.middleware';
import { validate } from '../../middleware/validate.middleware';
import { loginSchema } from '../../validators/auth.validator';
import {
  loginController,
  logoutController,
  meController,
  refreshController,
} from './auth.controller';

const router = Router();

router.post('/login', loginRateLimiter, validate({ body: loginSchema }), loginController);
router.post('/refresh', verifyCsrfCookie, refreshController);
router.post('/logout', verifyCsrfCookie, logoutController);
router.get('/me', authenticate, meController);

export default router;
