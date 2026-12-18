import { Router } from 'express';
import * as auth from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { loginBody, registerBody } from '../validators/auth.js';

export function authRoutes(env) {
  const router = Router();
  const loginLimiter = createRateLimiter(env.LOGIN_RATE_LIMIT_WINDOW_MS, env.LOGIN_RATE_LIMIT_MAX);
  const registerLimiter = createRateLimiter(
    env.REGISTER_RATE_LIMIT_WINDOW_MS,
    env.REGISTER_RATE_LIMIT_MAX,
  );

  router.post('/register', registerLimiter, validate({ body: registerBody }), auth.register);
  router.post('/login', loginLimiter, validate({ body: loginBody }), auth.login);
  router.get('/me', authenticate, auth.me);
  router.post('/logout', authenticate, auth.logout);
  return router;
}
