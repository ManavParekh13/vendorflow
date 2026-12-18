import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { pinoHttp } from 'pino-http';
import { logger as defaultLogger } from './config/logger.js';
import { apiRouter } from './routes/index.js';
import { notFound, errorHandler } from './middleware/error.js';

export function createApp(env, { logger = defaultLogger } = {}) {
  const app = express();
  app.locals.env = env;
  app.set('trust proxy', env.TRUST_PROXY);

  // `ip` is the client address after TRUST_PROXY; the deploy smoke test compares it with the caller.
  app.use(pinoHttp({ logger, customProps: (req) => ({ ip: req.ip }) }));
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGINS }));
  app.use(express.json({ limit: '100kb' }));

  app.use('/api/v1', apiRouter(env));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
