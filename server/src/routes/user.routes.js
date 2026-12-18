import { Router } from 'express';
import * as users from '../controllers/user.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import { createUserBody, listUsersQuery, roleBody, statusBody } from '../validators/user.js';

export const userRoutes = Router();

userRoutes.use(authenticate, authorize('ADMIN'));
userRoutes.get('/', validate({ query: listUsersQuery }), users.list);
userRoutes.post('/', validate({ body: createUserBody }), users.create);
userRoutes.patch('/:id/role', validate({ params: idParams, body: roleBody }), users.changeRole);
userRoutes.patch(
  '/:id/status',
  validate({ params: idParams, body: statusBody }),
  users.changeStatus,
);
