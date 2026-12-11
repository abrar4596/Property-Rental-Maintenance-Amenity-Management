import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { ERROR_CODES } from '@property-ops/shared';
import { AppError } from '../utils/AppError.js';
import { reportUnhandledError } from '../config/errorMonitoring.js';
import type { AuthenticatedRequest } from './auth.js';

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(
    new AppError(404, ERROR_CODES.NOT_FOUND, `Route ${req.method} ${req.originalUrl} not found`),
  );
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: 'Validation failed',
        details: err.flatten(),
      },
    });
    return;
  }

  reportUnhandledError(err, {
    requestId: (req as unknown as { requestId?: string }).requestId,
    method: req.method,
    path: req.originalUrl,
    userId: (req as Partial<AuthenticatedRequest>).user?.id,
  });
  res.status(500).json({
    error: {
      code: ERROR_CODES.INTERNAL_ERROR,
      message: 'Internal server error',
    },
  });
};
