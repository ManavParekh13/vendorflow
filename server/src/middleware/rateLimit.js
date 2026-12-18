import { rateLimit } from 'express-rate-limit';
import { sendError } from '../utils/response.js';

export const createRateLimiter = (windowMs, limit) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res) =>
      sendError(res, 429, 'RATE_LIMITED', 'Too many attempts. Try again later.'),
  });
