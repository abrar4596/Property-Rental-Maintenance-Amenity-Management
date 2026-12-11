import crypto from 'node:crypto';
import type { RequestHandler } from 'express';
import { ERROR_CODES } from '@property-ops/shared';
import { AppError } from '../utils/AppError.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const csrfProtection: RequestHandler = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }

  // Only enforce CSRF when the client holds an authenticated session cookie or csrf_token cookie
  const hasSessionCookie = Boolean(req.cookies?.access_token || req.cookies?.refresh_token);
  const cookieToken = req.cookies?.csrf_token as string | undefined;

  if (!hasSessionCookie && !cookieToken) {
    next();
    return;
  }

  const headerToken = req.headers['x-csrf-token'];
  if (typeof headerToken !== 'string' || !cookieToken) {
    next(new AppError(403, ERROR_CODES.FORBIDDEN, 'Missing CSRF token'));
    return;
  }

  const cookieBuf = Buffer.from(cookieToken);
  const headerBuf = Buffer.from(headerToken);
  if (cookieBuf.length !== headerBuf.length || !crypto.timingSafeEqual(cookieBuf, headerBuf)) {
    next(new AppError(403, ERROR_CODES.FORBIDDEN, 'Invalid CSRF token'));
    return;
  }

  next();
};
