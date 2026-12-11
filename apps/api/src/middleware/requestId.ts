import crypto from 'node:crypto';
import type { RequestHandler } from 'express';

export const requestIdMiddleware: RequestHandler = (req, res, next) => {
  const incoming = req.headers['x-request-id'];
  const requestId =
    typeof incoming === 'string' && incoming.trim().length > 0
      ? incoming.trim().slice(0, 64)
      : crypto.randomUUID();
  (req as unknown as { requestId: string }).requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
};
