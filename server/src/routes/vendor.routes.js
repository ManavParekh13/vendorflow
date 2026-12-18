import { Router } from 'express';
import * as vendors from '../controllers/vendor.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import { createVendorBody, listVendorsQuery, updateVendorBody } from '../validators/vendor.js';

export const vendorRoutes = Router();
const canManage = authorize('ADMIN', 'PROCUREMENT_OFFICER');

vendorRoutes.use(authenticate);
vendorRoutes.get('/', validate({ query: listVendorsQuery }), vendors.list);
vendorRoutes.get('/:id', validate({ params: idParams }), vendors.get);
vendorRoutes.post('/', canManage, validate({ body: createVendorBody }), vendors.create);
vendorRoutes.patch(
  '/:id',
  canManage,
  validate({ params: idParams, body: updateVendorBody }),
  vendors.update,
);
vendorRoutes.patch('/:id/archive', canManage, validate({ params: idParams }), vendors.archive);
vendorRoutes.patch('/:id/restore', canManage, validate({ params: idParams }), vendors.restore);
