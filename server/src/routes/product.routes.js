import { Router } from 'express';
import * as products from '../controllers/product.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import {
  createProductBody,
  listProductsQuery,
  lowStockQuery,
  updateProductBody,
} from '../validators/product.js';

export const productRoutes = Router();
const canManage = authorize('ADMIN', 'PROCUREMENT_OFFICER');

productRoutes.use(authenticate);
// Static path before /:id (CR-24).
productRoutes.get('/low-stock', validate({ query: lowStockQuery }), products.lowStock);
productRoutes.get('/', validate({ query: listProductsQuery }), products.list);
productRoutes.get('/:id', validate({ params: idParams }), products.get);
productRoutes.post('/', canManage, validate({ body: createProductBody }), products.create);
productRoutes.patch(
  '/:id',
  canManage,
  validate({ params: idParams, body: updateProductBody }),
  products.update,
);
productRoutes.patch('/:id/archive', canManage, validate({ params: idParams }), products.archive);
productRoutes.patch('/:id/restore', canManage, validate({ params: idParams }), products.restore);
