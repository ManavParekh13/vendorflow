import mongoose from 'mongoose';
import { loadEnv } from './config/env.js';
import { connectDb, assertReplicaSet } from './config/db.js';
import { logger } from './config/logger.js';
import { createApp } from './app.js';

try {
  const env = loadEnv();
  await connectDb(env.MONGODB_URI);
  await assertReplicaSet();

  const server = createApp(env).listen(env.PORT, () =>
    logger.info({ port: env.PORT }, 'server listening'),
  );

  const shutdown = (signal) => {
    logger.info({ signal }, 'shutting down');
    setTimeout(() => process.exit(1), 10_000).unref();
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
} catch (err) {
  logger.fatal({ err }, err.message);
  await mongoose.disconnect();
  process.exit(1);
}
