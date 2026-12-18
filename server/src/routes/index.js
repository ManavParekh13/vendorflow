import { Router } from 'express';
import { health, ready } from '../controllers/health.controller.js';
import { authRoutes } from './auth.routes.js';
import { userRoutes } from './user.routes.js';
import { vendorRoutes } from './vendor.routes.js';
import { productRoutes } from './product.routes.js';
import { purchaseOrderRoutes } from './purchaseOrder.routes.js';
import { activityLogRoutes, dashboardRoutes } from './dashboard.routes.js';

export function apiRouter(env) {
  const router = Router();
  router.get('/health', health);
  router.get('/ready', ready);
  router.use('/auth', authRoutes(env));
  router.use('/users', userRoutes);
  router.use('/vendors', vendorRoutes);
  router.use('/products', productRoutes);
  router.use('/purchase-orders', purchaseOrderRoutes);
  router.use('/dashboard', dashboardRoutes);
  router.use('/activity-logs', activityLogRoutes);
  return router;
}
