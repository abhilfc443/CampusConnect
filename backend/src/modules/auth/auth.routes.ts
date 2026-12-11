import { Router, Request, Response } from 'express';
import { env, isProduction } from '../../config/env';
import { authenticate } from '../../middleware/auth';
import { authRateLimiter } from '../../middleware/rateLimit';
import { asyncHandler } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';
import {
  activateAccountSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from './auth.schema';
import * as authService from './auth.service';

export const authRouter = Router();

const REFRESH_COOKIE_NAME = 'cc_refresh_token';
const ACCESS_COOKIE_NAME = 'cc_access_token';

function setAuthCookies(res: Response, accessToken: string, refreshToken: string) {
  const cookieBase = {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax' as const,
    path: '/',
  };

  res.cookie(ACCESS_COOKIE_NAME, accessToken, {
    ...cookieBase,
    maxAge: 15 * 60 * 1000,
  });
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    ...cookieBase,
    maxAge: env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
  });
}

function clearAuthCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE_NAME, { path: '/' });
  res.clearCookie(REFRESH_COOKIE_NAME, { path: '/' });
}

authRouter.post(
  '/login',
  authRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const body = loginSchema.parse(req.body);
    const result = await authService.loginUser({
      email: body.email,
      password: body.password,
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });

    setAuthCookies(res, result.accessToken, result.refreshToken);
    return sendSuccess(res, {
      user: result.user,
      accessToken: result.accessToken,
      sessionId: result.sessionId,
    });
  })
);

authRouter.post(
  '/refresh',
  asyncHandler(async (req: Request, res: Response) => {
    const rawToken =
      (typeof req.cookies?.[REFRESH_COOKIE_NAME] === 'string' && req.cookies[REFRESH_COOKIE_NAME]) ||
      (typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : '');

    if (!rawToken) {
      clearAuthCookies(res);
      return res.status(401).json({
        success: false,
        error: { code: 'NO_REFRESH_TOKEN', message: 'Refresh token missing' },
      });
    }

    const result = await authService.rotateRefreshSession({
      rawRefreshToken: rawToken,
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });

    setAuthCookies(res, result.accessToken, result.refreshToken);
    return sendSuccess(res, {
      user: result.user,
      accessToken: result.accessToken,
    });
  })
);

authRouter.post(
  '/logout',
  asyncHandler(async (req: Request, res: Response) => {
    const rawToken = typeof req.cookies?.[REFRESH_COOKIE_NAME] === 'string' ? req.cookies[REFRESH_COOKIE_NAME] : undefined;
    await authService.logoutSession(rawToken);
    clearAuthCookies(res);
    return sendSuccess(res, { message: 'Signed out successfully' });
  })
);

authRouter.post(
  '/activate',
  authRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const body = activateAccountSchema.parse(req.body);
    const user = await authService.activateInvitedAccount({
      token: body.token,
      password: body.password,
      fullName: body.fullName,
      ipAddress: req.ip,
    });
    return sendSuccess(res, { user, message: 'Account activated successfully. You may now sign in.' });
  })
);

authRouter.post(
  '/forgot-password',
  authRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const body = forgotPasswordSchema.parse(req.body);
    const result = await authService.requestPasswordReset(body.email, req.ip);
    return sendSuccess(res, result);
  })
);

authRouter.post(
  '/reset-password',
  authRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const body = resetPasswordSchema.parse(req.body);
    await authService.resetPasswordWithToken(body.token, body.password, req.ip);
    return sendSuccess(res, { message: 'Password has been reset successfully. Please sign in.' });
  })
);

authRouter.get(
  '/me',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const user = await authService.getUserProfile(req.user!.id);
    return sendSuccess(res, { user });
  })
);

authRouter.patch(
  '/profile',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const body = updateProfileSchema.parse(req.body);
    const user = await authService.updateUserProfile(req.user!.id, body);
    return sendSuccess(res, { user });
  })
);

authRouter.post(
  '/change-password',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const body = changePasswordSchema.parse(req.body);
    await authService.changeUserPassword({
      userId: req.user!.id,
      currentPassword: body.currentPassword,
      newPassword: body.newPassword,
      ipAddress: req.ip,
    });
    clearAuthCookies(res);
    return sendSuccess(res, { message: 'Password updated. Please sign in again.' });
  })
);

authRouter.get(
  '/sessions',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const sessions = await authService.listUserSessions(req.user!.id);
    return sendSuccess(res, { sessions });
  })
);

authRouter.delete(
  '/sessions/:sessionId',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await authService.revokeUserSession(req.user!.id, req.params.sessionId);
    return sendSuccess(res, { message: 'Session revoked' });
  })
);

authRouter.post(
  '/deactivate',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await authService.deactivateSelfAccount(req.user!.id, req.ip);
    clearAuthCookies(res);
    return sendSuccess(res, { message: 'Account deactivated' });
  })
);
