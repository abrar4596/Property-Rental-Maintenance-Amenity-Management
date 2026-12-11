import { logger } from './logger.js';

export interface ErrorReportContext {
  requestId?: string;
  method?: string;
  path?: string;
  userId?: string;
}

export function reportUnhandledError(err: unknown, context: ErrorReportContext): void {
  logger.error({ err, ...context }, 'Unhandled error reported');

  const webhookUrl = process.env.ERROR_WEBHOOK_URL;
  if (!webhookUrl) return;

  const message = err instanceof Error ? err.message : String(err);
  void fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      service: 'property-ops-api',
      environment: process.env.NODE_ENV ?? 'development',
      message,
      ...context,
      timestamp: new Date().toISOString(),
    }),
  }).catch((hookErr: unknown) => {
    logger.warn({ hookErr }, 'Failed to deliver error webhook');
  });
}
