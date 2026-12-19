import { getEnv } from './config/env.js';
import { connectDb, disconnectDb } from './config/db.js';
import { logger } from './config/logger.js';
import { createApp } from './app.js';

async function main(): Promise<void> {
  const env = getEnv();

  // Connect before listening: if MongoDB is unreachable we fail fast with a clear,
  // actionable error instead of accepting requests that can never succeed.
  await connectDb(env.MONGODB_URI);

  const app = createApp({ clientUrl: env.CLIENT_URL });
  const server = app.listen(env.PORT);

  await new Promise<void>((resolve, reject) => {
    server.once('listening', () => {
      logger.info({ port: env.PORT, env: env.NODE_ENV }, 'API server listening');
      resolve();
    });
    server.once('error', (err: NodeJS.ErrnoException) => {
      reject(
        err.code === 'EADDRINUSE'
          ? new Error(
              `Port ${env.PORT} is already in use. Stop the process using it or set PORT to a free port.`,
            )
          : err,
      );
    });
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Shutting down gracefully');
    server.close(() => {
      void disconnectDb().finally(() => process.exit(0));
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

// Last-resort handlers so a stray rejection/exception is logged clearly instead of
// vanishing (or crashing with an opaque stack) after startup.
process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'Unhandled promise rejection');
  process.exit(1);
});
process.on('uncaughtException', (err) => {
  logger.error({ err }, 'Uncaught exception');
  process.exit(1);
});

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  // Write directly to stderr so startup errors are always visible even if the logger is silent.
  console.error(`Failed to start API server:\n${message}`);
  process.exit(1);
});
