import { Router } from 'express';
import { health, ready } from '../controllers/health.controller.js';
import { authRoutes } from './auth.routes.js';
import { userRoutes } from './user.routes.js';

export function apiRouter(env) {
  const router = Router();
  router.get('/health', health);
  router.get('/ready', ready);
  router.use('/auth', authRoutes(env));
  router.use('/users', userRoutes);
  return router;
}
