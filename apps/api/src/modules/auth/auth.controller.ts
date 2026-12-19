import type { RequestHandler, Response } from 'express';
import {
  ERROR_CODES,
  type AcceptInviteInput,
  type CreateInviteInput,
  type ForgotPasswordInput,
  type GoogleAuthInput,
  type ListInvitesQuery,
  type LoginInput,
  type ResetPasswordInput,
  type RegisterInput,
} from '@property-ops/shared';
import type { AuthenticatedRequest } from '../../middleware/auth.js';
import { AppError } from '../../utils/AppError.js';
import * as authService from './auth.service.js';

function setAuthCookies(res: Response, tokens: authService.AuthSessionTokens): void {
  const isProd = process.env.NODE_ENV === 'production';

  res.cookie('access_token', tokens.accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: 15 * 60 * 1000,
  });

  res.cookie('refresh_token', tokens.refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/api/v1/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  res.cookie('csrf_token', tokens.csrfToken, {
    httpOnly: false,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function clearAuthCookies(res: Response): void {
  res.clearCookie('access_token', { path: '/' });
  res.clearCookie('refresh_token', { path: '/api/v1/auth' });
  res.clearCookie('csrf_token', { path: '/' });
}

export function createAuthController(verifyGoogleToken?: authService.GoogleTokenVerifier) {
  const login: RequestHandler = async (req, res, next) => {
    try {
      const { email, password } = req.body as LoginInput;
      const tokens = await authService.loginWithPassword(email, password);
      setAuthCookies(res, tokens);
      res.status(200).json({ data: { user: tokens.user } });
    } catch (err) {
      next(err);
    }
  };

  const register: RequestHandler = async (req, res, next) => {
    try {
      const tokens = await authService.registerAccount(req.body as RegisterInput);
      setAuthCookies(res, tokens);
      res.status(201).json({ data: { user: tokens.user } });
    } catch (err) {
      next(err);
    }
  };

  const google: RequestHandler = async (req, res, next) => {
    try {
      const { idToken } = req.body as GoogleAuthInput;
      const tokens = await authService.loginWithGoogle(idToken, verifyGoogleToken);
      setAuthCookies(res, tokens);
      res.status(200).json({ data: { user: tokens.user } });
    } catch (err) {
      next(err);
    }
  };

  const refresh: RequestHandler = async (req, res, next) => {
    try {
      const refreshToken = req.cookies?.refresh_token as string | undefined;
      const tokens = await authService.refreshSession(refreshToken);
      setAuthCookies(res, tokens);
      res.status(200).json({ data: { user: tokens.user } });
    } catch (err) {
      next(err);
    }
  };

  const logout: RequestHandler = async (req, res, next) => {
    try {
      const { user } = req as AuthenticatedRequest;
      await authService.logout(user.id);
      clearAuthCookies(res);
      res.status(200).json({ data: { ok: true } });
    } catch (err) {
      next(err);
    }
  };

  const me: RequestHandler = (req, res) => {
    const { user } = req as AuthenticatedRequest;
    res.status(200).json({ data: { user } });
  };

  const forgotPassword: RequestHandler = async (req, res, next) => {
    try {
      const { email } = req.body as ForgotPasswordInput;
      await authService.forgotPassword(email);
      res.status(200).json({ data: { ok: true } });
    } catch (err) {
      next(err);
    }
  };

  const resetPassword: RequestHandler = async (req, res, next) => {
    try {
      const { token, newPassword } = req.body as ResetPasswordInput;
      await authService.resetPassword(token, newPassword);
      res.status(200).json({ data: { ok: true } });
    } catch (err) {
      next(err);
    }
  };

  const verifyInvite: RequestHandler = async (req, res, next) => {
    try {
      const token = typeof req.query.token === 'string' ? req.query.token : '';
      if (!token) {
        next(new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Invite token is required'));
        return;
      }
      const details = await authService.verifyInviteToken(token);
      res.status(200).json({ data: details });
    } catch (err) {
      next(err);
    }
  };

  const acceptInvite: RequestHandler = async (req, res, next) => {
    try {
      const tokens = await authService.acceptInvite(req.body as AcceptInviteInput);
      setAuthCookies(res, tokens);
      res.status(200).json({ data: { user: tokens.user } });
    } catch (err) {
      next(err);
    }
  };

  const createInvite: RequestHandler = async (req, res, next) => {
    try {
      const { user } = req as AuthenticatedRequest;
      const result = await authService.createInvite(user, req.body as CreateInviteInput);
      res.status(201).json({
        data: {
          invite: {
            id: result.invite._id.toString(),
            email: result.invite.email,
            role: result.invite.role,
            propertyId: result.invite.propertyId?.toString(),
            unitId: result.invite.unitId?.toString(),
            status: result.invite.status,
            expiresAt: result.invite.expiresAt.toISOString(),
          },
          inviteUrl: result.inviteUrl,
        },
      });
    } catch (err) {
      next(err);
    }
  };

  const listInvites: RequestHandler = async (req, res, next) => {
    try {
      const { user } = req as AuthenticatedRequest;
      const query = (req as unknown as { validatedQuery: ListInvitesQuery }).validatedQuery;
      const result = await authService.listInvites(user.id, query);
      res.status(200).json({
        data: result.data.map((inv) => ({
          id: inv._id.toString(),
          email: inv.email,
          role: inv.role,
          propertyId: inv.propertyId?.toString(),
          unitId: inv.unitId?.toString(),
          status: inv.status,
          expiresAt: inv.expiresAt.toISOString(),
          createdAt: inv.createdAt.toISOString(),
        })),
        pagination: result.pagination,
      });
    } catch (err) {
      next(err);
    }
  };

  const revokeInvite: RequestHandler = async (req, res, next) => {
    try {
      const { user } = req as AuthenticatedRequest;
      await authService.revokeInvite(user.id, String(req.params.id));
      res.status(200).json({ data: { ok: true } });
    } catch (err) {
      next(err);
    }
  };

  return {
    login,
    register,
    google,
    refresh,
    logout,
    me,
    forgotPassword,
    resetPassword,
    verifyInvite,
    acceptInvite,
    createInvite,
    listInvites,
    revokeInvite,
  };
}
