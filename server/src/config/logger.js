import pino from 'pino';

export const loggerOptions = {
  level: process.env.LOG_LEVEL || 'info',
  // Request bodies are never logged; headers that carry credentials are redacted.
  redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
};

export const logger = pino(loggerOptions);
