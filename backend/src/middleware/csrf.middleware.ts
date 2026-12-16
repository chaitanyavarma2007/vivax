import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';

/**
 * Double-submit cookie CSRF protection for cookie-authenticated endpoints.
 * Ensures state-changing requests using cookies carry a matching X-CSRF-Token header.
 */
export function verifyCsrfCookie(req: Request, _res: Response, next: NextFunction): void {
  const refreshCookie = req.cookies?.vivax_refresh;
  if (!refreshCookie) {
    return next();
  }

  const csrfCookie = req.cookies?.[env.CSRF_COOKIE_NAME];
  const csrfHeader = req.header('x-csrf-token');

  if (!csrfCookie || !csrfHeader) {
    return next(ApiError.forbidden('Missing CSRF token for cookie-authenticated request', 'CSRF_TOKEN_MISSING'));
  }

  const cookieBuf = Buffer.from(csrfCookie, 'utf8');
  const headerBuf = Buffer.from(csrfHeader, 'utf8');

  if (cookieBuf.length !== headerBuf.length || !crypto.timingSafeEqual(cookieBuf, headerBuf)) {
    return next(ApiError.forbidden('Invalid CSRF token', 'CSRF_TOKEN_INVALID'));
  }

  next();
}
