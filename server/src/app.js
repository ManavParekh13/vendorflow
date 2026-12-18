import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { pinoHttp } from 'pino-http';
import { logger } from './config/logger.js';
import { apiRouter } from './routes/index.js';
import { notFound, errorHandler } from './middleware/error.js';

export function createApp(env) {
  const app = express();
  app.locals.env = env;
  app.set('trust proxy', env.TRUST_PROXY);

  app.use(pinoHttp({ logger }));
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGINS }));
  app.use(express.json({ limit: '100kb' }));

  app.use('/api/v1', apiRouter);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
