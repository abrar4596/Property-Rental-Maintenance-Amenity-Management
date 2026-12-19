import express, { type Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { pinoHttp } from 'pino-http';
import { ERROR_CODES } from '@property-ops/shared';
import { logger } from './config/logger.js';
import { getDbState } from './config/db.js';
import { csrfProtection } from './middleware/csrf.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import type { GoogleTokenVerifier } from './modules/auth/auth.service.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { propertiesRouter } from './modules/properties/properties.routes.js';
import { ticketsRouter } from './modules/tickets/tickets.routes.js';
import { amenitiesRouter } from './modules/amenities/amenities.routes.js';
import { bookingsRouter } from './modules/bookings/bookings.routes.js';
import { dashboardRouter } from './modules/dashboard/dashboard.routes.js';

export interface CreateAppOptions {
  clientUrl: string;
  checkDbState?: () => 'connected' | 'disconnected';
  verifyGoogleToken?: GoogleTokenVerifier;
}

export function createApp(options: CreateAppOptions): Express {
  const app = express();
  const checkDbState = options.checkDbState ?? getDbState;

  app.set('trust proxy', 1);
  app.use(requestIdMiddleware);
  app.use(helmet());
  // Normalize the allowed origin: a trailing slash (e.g. "http://localhost:5173/") never
  // matches the browser's Origin header and would silently block credentialed requests.
  const allowedOrigin = options.clientUrl.replace(/\/+$/, '');
  app.use(
    cors({
      origin: allowedOrigin,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(pinoHttp({ logger }));
  app.use(csrfProtection);

  app.get('/api/v1/health', (_req, res) => {
    const db = checkDbState();
    if (db !== 'connected') {
      res.status(503).json({
        error: {
          code: ERROR_CODES.SERVICE_UNAVAILABLE,
          message: 'Database is not connected',
          details: { db },
        },
      });
      return;
    }

    res.status(200).json({
      data: {
        status: 'ok',
        db,
      },
    });
  });

  app.use('/api/v1/auth', createAuthRouter(options.verifyGoogleToken));
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/properties', propertiesRouter);
  app.use('/api/v1/tickets', ticketsRouter);
  app.use('/api/v1/amenities', amenitiesRouter);
  app.use('/api/v1/bookings', bookingsRouter);
  app.use('/api/v1/dashboard', dashboardRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
