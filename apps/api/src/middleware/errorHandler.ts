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

interface HttpErrorLike {
  status?: number;
  statusCode?: number;
  expose?: boolean;
  type?: string;
}

// Upstream middleware (notably body-parser) rejects bad requests with a plain Error carrying an HTTP
// status and `expose: true`. Without this branch such *client* errors (e.g. a malformed JSON body)
// would be reported as 500 INTERNAL_ERROR, which misleads the client (it looks like an outage) and
// wakes up on-call for what is really a bad request.
function toClientError(err: unknown): { status: number; message: string } | null {
  if (
    typeof err !== 'object' ||
    err === null ||
    err instanceof AppError ||
    err instanceof ZodError
  ) {
    return null;
  }

  const candidate = err as HttpErrorLike;
  const status =
    typeof candidate.status === 'number'
      ? candidate.status
      : typeof candidate.statusCode === 'number'
        ? candidate.statusCode
        : undefined;

  if (status === undefined || status < 400 || status >= 500 || candidate.expose !== true) {
    return null;
  }

  const message =
    candidate.type === 'entity.parse.failed'
      ? 'Malformed JSON request body'
      : candidate.type === 'entity.too.large'
        ? 'Request body is too large'
        : 'Invalid request';

  return { status, message };
}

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

  const clientError = toClientError(err);
  if (clientError) {
    res.status(clientError.status).json({
      error: {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: clientError.message,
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
