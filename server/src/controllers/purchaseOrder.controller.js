import * as pos from '../services/purchaseOrder.service.js';
import { sendSuccess } from '../utils/response.js';

const id = (req) => req.valid.params.id;

export const list = async (req, res) =>
  sendSuccess(res, await pos.listPurchaseOrders(req.valid.query));
export const get = async (req, res) => sendSuccess(res, await pos.getPurchaseOrder(id(req)));
export const create = async (req, res) =>
  sendSuccess(
    res,
    await pos.createPurchaseOrder(req.user, req.valid.body),
    'Purchase order created',
    201,
  );
export const update = async (req, res) =>
  sendSuccess(
    res,
    await pos.updatePurchaseOrder(req.user, id(req), req.valid.body),
    'Draft updated',
  );
export const submit = async (req, res) =>
  sendSuccess(res, await pos.submitPurchaseOrder(req.user, id(req)), 'Submitted for approval');
export const cancel = async (req, res) =>
  sendSuccess(res, await pos.cancelPurchaseOrder(req.user, id(req)), 'Purchase order cancelled');
