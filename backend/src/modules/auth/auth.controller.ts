import { Request, Response } from 'express';
import { env } from '../../config/env';
import { ApiError } from '../../utils/ApiError';
import { sendSuccess } from '../../utils/ApiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import { authService } from './auth.service';

function setAuthCookies(res: Response, refreshToken: string, csrfToken: string, expiresAt: Date) {
  res.cookie('vivax_refresh', refreshToken, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    expires: expiresAt,
    path: '/api/v1/auth',
  });
  res.cookie(env.CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    expires: expiresAt,
    path: '/',
  });
}

function clearAuthCookies(res: Response) {
  res.clearCookie('vivax_refresh', { path: '/api/v1/auth' });
  res.clearCookie(env.CSRF_COOKIE_NAME, { path: '/' });
}

export const loginController = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body;
  const result = await authService.login(email, password, req.ip);

  setAuthCookies(res, result.refreshToken, result.csrfToken, result.refreshExpiresAt);

  return sendSuccess(
    res,
    {
      accessToken: result.accessToken,
      csrfToken: result.csrfToken,
      user: result.user,
    },
    200,
    'Login successful'
  );
});

export const refreshController = asyncHandler(async (req: Request, res: Response) => {
  const refreshToken = req.cookies?.vivax_refresh as string | undefined;
  if (!refreshToken) {
    throw ApiError.unauthorized('Refresh token cookie is missing', 'REFRESH_TOKEN_MISSING');
  }

  const result = await authService.refresh(refreshToken);
  setAuthCookies(res, result.refreshToken, result.csrfToken, result.refreshExpiresAt);

  return sendSuccess(res, {
    accessToken: result.accessToken,
    csrfToken: result.csrfToken,
    user: result.user,
  });
});

export const logoutController = asyncHandler(async (req: Request, res: Response) => {
  const refreshToken = req.cookies?.vivax_refresh as string | undefined;
  await authService.logout(refreshToken, req.user?.id);
  clearAuthCookies(res);

  return sendSuccess(res, { loggedOut: true }, 200, 'Logged out successfully');
});

export const meController = asyncHandler(async (req: Request, res: Response) => {
  const user = await authService.getCurrentUser(req.user!.id);
  return sendSuccess(res, user);
});
