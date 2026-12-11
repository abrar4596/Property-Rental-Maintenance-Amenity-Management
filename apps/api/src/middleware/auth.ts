import type { Request, RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { ERROR_CODES, type Role } from '@property-ops/shared';
import { AppError } from '../utils/AppError.js';
import { getEnv } from '../config/env.js';
import { UserModel } from '../modules/users/user.model.js';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  propertyId?: string;
  unitId?: string;
}

export interface AuthenticatedRequest extends Request {
  user: AuthUser;
}

interface AccessTokenPayload {
  sub: string;
  role: Role;
}

export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    const token = req.cookies?.access_token as string | undefined;
    if (!token) {
      next(new AppError(401, ERROR_CODES.UNAUTHORIZED, 'Authentication required'));
      return;
    }

    const env = getEnv();
    let payload: AccessTokenPayload;
    try {
      payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    } catch {
      next(new AppError(401, ERROR_CODES.UNAUTHORIZED, 'Invalid or expired session'));
      return;
    }

    const user = await UserModel.findById(payload.sub).lean();
    if (!user || !user.isActive) {
      next(new AppError(401, ERROR_CODES.UNAUTHORIZED, 'Account is inactive or not found'));
      return;
    }

    (req as AuthenticatedRequest).user = {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      role: user.role,
      propertyId: user.propertyId?.toString(),
      unitId: user.unitId?.toString(),
    };

    next();
  } catch (err) {
    next(err);
  }
};

export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    const user = (req as Partial<AuthenticatedRequest>).user;
    if (!user) {
      next(new AppError(401, ERROR_CODES.UNAUTHORIZED, 'Authentication required'));
      return;
    }
    if (!roles.includes(user.role)) {
      next(new AppError(403, ERROR_CODES.FORBIDDEN, 'Insufficient permissions'));
      return;
    }
    next();
  };
}
