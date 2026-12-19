import mongoose from 'mongoose';
import { logger } from './logger.js';

// Fail fast per attempt with a clear error instead of hanging on the driver's 30s default
// when MongoDB is unreachable (e.g. "ECONNREFUSED ::1:27017").
const CONNECT_OPTIONS: mongoose.ConnectOptions = {
  dbName: 'property_ops',
  serverSelectionTimeoutMS: 2_000,
};

// A database started alongside the API (e.g. `docker compose up -d`) is often not ready yet:
// mongod takes a moment to boot, and a single-node replica set must finish initiating `rs0`
// before it accepts connections. Retry briefly (a few attempts over ~15s) so a cold start
// self-heals instead of the API giving up the instant the database is not yet listening.
const MAX_CONNECT_ATTEMPTS = 4;
const RETRY_BASE_DELAY_MS = 1_000;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let listenersAttached = false;

// mongoose.connection is an EventEmitter: an unhandled 'error' event would crash the
// process. Attaching a single lifecycle listener set keeps the connection observable and
// avoids dangling/duplicated handlers across reconnects.
function attachConnectionListeners(): void {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on('error', (err) => {
    logger.error({ err }, 'MongoDB connection error');
  });
  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB disconnected');
  });
  mongoose.connection.on('reconnected', () => {
    logger.info('MongoDB reconnected');
  });
}

// Turn a failed connection attempt into short, actionable guidance so a stopped service, a
// standalone server, or an uninitialized replica set are each diagnosed precisely instead of
// surfacing a bare "ECONNREFUSED" / "server selection timed out" message.
export function describeMongoFailure(uri: string, err: unknown): string[] {
  const pending: unknown[] = [err];
  const seen = new Set<object>();
  const messages: string[] = [];
  const codeNames: string[] = [];
  const serverTypes: string[] = [];

  while (pending.length > 0) {
    const current = pending.shift();
    if (current instanceof Error) messages.push(current.message);
    if (typeof current !== 'object' || current === null || seen.has(current)) continue;
    seen.add(current);

    const details = current as {
      cause?: unknown;
      codeName?: unknown;
      error?: unknown;
      message?: unknown;
      reason?: unknown;
      servers?: unknown;
      type?: unknown;
    };
    if (typeof details.message === 'string') messages.push(details.message);
    if (typeof details.codeName === 'string') codeNames.push(details.codeName);
    if (typeof details.type === 'string') serverTypes.push(details.type);
    pending.push(details.cause, details.error, details.reason);

    if (details.servers instanceof Map) {
      pending.push(...details.servers.values());
    }
  }

  const lower = messages.join(' ').toLowerCase();

  const unreachable = /econnrefused|connection refused|etimedout|timed out|serverselection/.test(
    lower,
  );
  const notReplicaSet =
    codeNames.includes('NoReplicationEnabled') ||
    serverTypes.includes('Standalone') ||
    /not running with --replset|not a replica set/.test(lower);
  const notInitialized =
    codeNames.some((name) =>
      ['NotWritablePrimary', 'NotYetInitialized', 'NotPrimaryNoSecondaryOk'].includes(name),
    ) ||
    /no replset config|replsetnoconfig|not initialized|no primary|not the primary|not primary/.test(
      lower,
    );

  const hints: string[] = [];

  if (notReplicaSet) {
    hints.push('MongoDB is running as a standalone, not a replica set.');
    hints.push('Restart it with `--replSet rs0`, then in mongosh run:');
    hints.push('rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "127.0.0.1:27017" }] })');
  } else if (notInitialized) {
    hints.push(
      'The replica set `rs0` is not initialized yet (transactions require a replica set).',
    );
    hints.push('In mongosh run:');
    hints.push('rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "127.0.0.1:27017" }] })');
  } else if (unreachable) {
    hints.push('The MongoDB service is not running or is not listening on that address.');
    hints.push(
      'Windows service: check `Get-Service MongoDB` and start it with `Start-Service MongoDB`.',
    );
    hints.push('Docker: `docker compose up -d mongodb` (it also initiates rs0).');
    if (/(^|[/@.])localhost(?=[:/]|$)/i.test(uri)) {
      hints.push(
        'Tip: `localhost` can resolve to IPv6 ::1 while MongoDB binds IPv4 127.0.0.1 only, ' +
          'producing `ECONNREFUSED ::1:27017`; using `127.0.0.1` in MONGODB_URI avoids that.',
      );
    }
  }

  return hints;
}

// Never surface credentials from a connection string in logs or error messages.
export function redactMongoUri(uri: string): string {
  try {
    const parsed = new URL(uri);
    if (parsed.username || parsed.password) {
      parsed.username = '***';
      parsed.password = '***';
    }
    return parsed.toString();
  } catch {
    return '<unparseable MONGODB_URI>';
  }
}

export async function connectDb(uri: string): Promise<void> {
  attachConnectionListeners();
  mongoose.set('strictQuery', true);

  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_CONNECT_ATTEMPTS; attempt += 1) {
    try {
      await mongoose.connect(uri, CONNECT_OPTIONS);
      logger.info({ attempt }, 'Connected to MongoDB');
      return;
    } catch (err) {
      lastError = err;
      if (attempt < MAX_CONNECT_ATTEMPTS) {
        const retryDelay = RETRY_BASE_DELAY_MS * attempt;
        logger.warn(
          {
            attempt,
            maxAttempts: MAX_CONNECT_ATTEMPTS,
            retryInMs: retryDelay,
            reason: err instanceof Error ? err.message : String(err),
          },
          'MongoDB connection failed; retrying',
        );
        await delay(retryDelay);
      }
    }
  }

  const reason = lastError instanceof Error ? lastError.message : String(lastError);
  const hints = describeMongoFailure(uri, lastError);
  const guidance = hints.length > 0 ? `\n${hints.map((hint) => `- ${hint}`).join('\n')}` : '';
  throw new Error(
    `Could not connect to MongoDB at ${redactMongoUri(uri)} after ${MAX_CONNECT_ATTEMPTS} attempts ` +
      `(${reason}).${guidance}\nSee docs/DEPLOYMENT.md and docker-compose.yml.`,
    { cause: lastError },
  );
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
  logger.info('Disconnected from MongoDB');
}

export function getDbState(): 'connected' | 'disconnected' {
  return mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
}
