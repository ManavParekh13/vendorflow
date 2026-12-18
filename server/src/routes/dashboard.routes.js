import { Router } from 'express';
import { z } from 'zod';
import * as dashboard from '../controllers/dashboard.controller.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { listActivityQuery } from '../validators/activity.js';

// Every authenticated role reads the dashboard and the activity log (D-20).
const noQuery = validate({ query: z.strictObject({}) });

export const dashboardRoutes = Router();
dashboardRoutes.use(authenticate);
dashboardRoutes.get('/summary', noQuery, dashboard.summary);
dashboardRoutes.get('/procurement-trends', noQuery, dashboard.trends);

export const activityLogRoutes = Router();
activityLogRoutes.use(authenticate);
activityLogRoutes.get('/', validate({ query: listActivityQuery }), dashboard.activity);
