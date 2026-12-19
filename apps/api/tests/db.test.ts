import { describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import {
  connectDb,
  describeMongoFailure,
  disconnectDb,
  redactMongoUri,
} from '../src/config/db.js';

describe('describeMongoFailure', () => {
  const uri = 'mongodb://localhost:27017/property_ops?replicaSet=rs0';

  it('guides the operator to start the service when the connection is refused', () => {
    const hints = describeMongoFailure(
      uri,
      new Error('connect ECONNREFUSED ::1:27017, 127.0.0.1:27017'),
    ).join('\n');

    expect(hints).toMatch(/not running/i);
    expect(hints).toMatch(/Start-Service MongoDB/);
    // localhost + IPv6 gotcha is called out when localhost is used.
    expect(hints).toMatch(/::1/);
  });

  it('tells the operator how to initialize rs0 when it is not yet initiated', () => {
    const hints = describeMongoFailure(uri, { codeName: 'NotWritablePrimary' }).join('\n');
    expect(hints).toMatch(/not initialized/i);
    expect(hints).toMatch(/rs\.initiate/);
  });

  it('explains when MongoDB is running as a standalone instead of a replica set', () => {
    const hints = describeMongoFailure(uri, { codeName: 'NoReplicationEnabled' }).join('\n');
    expect(hints).toMatch(/standalone/i);
    expect(hints).toMatch(/--replSet/);
  });

  it('recognizes standalone servers reported inside a server-selection error', () => {
    const error = Object.assign(new Error('Server selection timed out'), {
      reason: {
        servers: new Map([['127.0.0.1:27017', { type: 'Standalone' }]]),
      },
    });

    const hints = describeMongoFailure(uri, error).join('\n');
    expect(hints).toMatch(/standalone/i);
    expect(hints).not.toMatch(/service is not running/i);
  });

  it('recognizes an uninitialized replica set reported in topology details', () => {
    const error = Object.assign(new Error('Server selection timed out'), {
      reason: {
        type: 'ReplicaSetNoPrimary',
        servers: new Map([
          ['127.0.0.1:27017', { type: 'Unknown', error: new Error('No replset config found') }],
        ]),
      },
    });

    const hints = describeMongoFailure(uri, error).join('\n');
    expect(hints).toMatch(/not initialized/i);
    expect(hints).toMatch(/rs\.initiate/);
  });

  it('does not mistake a refused connection for an uninitialized replica set', () => {
    const error = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:27017'), {
      reason: {
        type: 'ReplicaSetNoPrimary',
        servers: new Map([['127.0.0.1:27017', { type: 'Unknown' }]]),
      },
    });

    const hints = describeMongoFailure(uri, error).join('\n');
    expect(hints).toMatch(/service is not running/i);
    expect(hints).not.toMatch(/not initialized/i);
  });
});

describe('redactMongoUri', () => {
  it('never exposes credentials', () => {
    const redacted = redactMongoUri('mongodb://user:secret@localhost:27017/property_ops');
    expect(redacted).not.toContain('secret');
    expect(redacted).toContain('***');
  });
});

describe('connectDb', () => {
  it('uses the property_ops database when the URI has no database path', async () => {
    const mongo = await MongoMemoryServer.create();

    try {
      await connectDb(mongo.getUri());
      expect(mongoose.connection.name).toBe('property_ops');
    } finally {
      await disconnectDb();
      await mongo.stop();
    }
  });
});
