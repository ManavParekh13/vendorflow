import * as products from '../services/product.service.js';
import { sendSuccess } from '../utils/response.js';

export const list = async (req, res) =>
  sendSuccess(res, await products.listProducts(req.valid.query));
export const lowStock = async (req, res) =>
  sendSuccess(res, await products.listLowStock(req.valid.query));
export const get = async (req, res) =>
  sendSuccess(res, await products.getProduct(req.valid.params.id));
export const create = async (req, res) =>
  sendSuccess(res, await products.createProduct(req.user, req.valid.body), 'Product created', 201);
export const update = async (req, res) =>
  sendSuccess(
    res,
    await products.updateProduct(req.user, req.valid.params.id, req.valid.body),
    'Product updated',
  );
export const archive = async (req, res) =>
  sendSuccess(
    res,
    await products.archiveProduct(req.user, req.valid.params.id),
    'Product archived',
  );
export const restore = async (req, res) =>
  sendSuccess(
    res,
    await products.restoreProduct(req.user, req.valid.params.id),
    'Product restored',
  );
