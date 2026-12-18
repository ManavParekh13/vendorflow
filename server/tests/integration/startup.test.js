import { describe, it, expect } from 'vitest';
import { spawn } from 'node:child_process';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { assertReplicaSet } from '../../src/config/db.js';
import { validEnv } from '../fixtures/env.js';

const fakeDb = (hello) => ({ admin: () => ({ command: async () => hello }) });

describe('SYS-02 replica-set startup check', () => {
  it('rejects a standalone server with CONFIG_ERROR', async () => {
    await expect(assertReplicaSet(fakeDb({ isWritablePrimary: true }))).rejects.toMatchObject({
      code: 'CONFIG_ERROR',
      message: 'CONFIG_ERROR: MongoDB must be a replica set to support transactions',
    });
  });

  it('accepts a replica set and mongos', async () => {
    await expect(assertReplicaSet(mongoose.connection.db)).resolves.toBeUndefined();
    await expect(assertReplicaSet(fakeDb({ msg: 'isdbgrid' }))).resolves.toBeUndefined();
  });

  it('server.js exits with CONFIG_ERROR and never listens on a standalone DB', async () => {
    const standalone = await MongoMemoryServer.create();
    try {
      const child = spawn(process.execPath, ['src/server.js'], {
        env: {
          ...process.env,
          ...validEnv,
          MONGODB_URI: standalone.getUri(),
          PORT: '0',
          LOG_LEVEL: 'info',
        },
      });
      let output = '';
      child.stdout.on('data', (d) => (output += d));
      child.stderr.on('data', (d) => (output += d));
      const code = await new Promise((resolve) => child.on('exit', resolve));
      expect(code).toBe(1);
      expect(output).toContain('CONFIG_ERROR: MongoDB must be a replica set');
      expect(output).not.toContain('server listening');
    } finally {
      await standalone.stop();
    }
  }, 60_000);
});
