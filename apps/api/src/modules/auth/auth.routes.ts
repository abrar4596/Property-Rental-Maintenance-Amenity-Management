import { Router } from 'express';
import {
  ROLES,
  acceptInviteSchema,
  createInviteSchema,
  forgotPasswordSchema,
  googleAuthSchema,
  listInvitesQuerySchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '@property-ops/shared';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { authRateLimiter } from '../../middleware/rateLimit.js';
import { validateBody, validateQuery } from '../../middleware/validate.js';
import type { GoogleTokenVerifier } from './auth.service.js';
import { createAuthController } from './auth.controller.js';

export function createAuthRouter(verifyGoogleToken?: GoogleTokenVerifier): Router {
  const router = Router();
  const controller = createAuthController(verifyGoogleToken);

  router.post('/login', authRateLimiter, validateBody(loginSchema), controller.login);
  router.post('/register', authRateLimiter, validateBody(registerSchema), controller.register);
  router.post('/google', authRateLimiter, validateBody(googleAuthSchema), controller.google);
  router.post('/refresh', controller.refresh);
  router.post('/logout', requireAuth, controller.logout);
  router.get('/me', requireAuth, controller.me);

  router.post(
    '/forgot-password',
    authRateLimiter,
    validateBody(forgotPasswordSchema),
    controller.forgotPassword,
  );
  router.post(
    '/reset-password',
    authRateLimiter,
    validateBody(resetPasswordSchema),
    controller.resetPassword,
  );

  router.get('/invites/verify', controller.verifyInvite);
  router.post(
    '/accept-invite',
    authRateLimiter,
    validateBody(acceptInviteSchema),
    controller.acceptInvite,
  );

  router.post(
    '/invites',
    requireAuth,
    requireRole(ROLES.MANAGER),
    validateBody(createInviteSchema),
    controller.createInvite,
  );
  router.get(
    '/invites',
    requireAuth,
    requireRole(ROLES.MANAGER),
    validateQuery(listInvitesQuerySchema),
    controller.listInvites,
  );
  router.delete('/invites/:id', requireAuth, requireRole(ROLES.MANAGER), controller.revokeInvite);

  return router;
}
