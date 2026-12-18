import { Router } from 'express';
import * as pos from '../controllers/purchaseOrder.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import { createPoBody, listPoQuery, updatePoBody } from '../validators/purchaseOrder.js';

export const purchaseOrderRoutes = Router();
const buyers = authorize('ADMIN', 'PROCUREMENT_OFFICER');
const byId = validate({ params: idParams });

purchaseOrderRoutes.use(authenticate);
purchaseOrderRoutes.get('/', validate({ query: listPoQuery }), pos.list);
purchaseOrderRoutes.get('/:id', byId, pos.get);
purchaseOrderRoutes.post('/', buyers, validate({ body: createPoBody }), pos.create);
purchaseOrderRoutes.patch(
  '/:id',
  buyers,
  validate({ params: idParams, body: updatePoBody }),
  pos.update,
);
purchaseOrderRoutes.post('/:id/submit', buyers, byId, pos.submit);
purchaseOrderRoutes.post('/:id/cancel', buyers, byId, pos.cancel);
