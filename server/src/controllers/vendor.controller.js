import * as vendors from '../services/vendor.service.js';
import { sendSuccess } from '../utils/response.js';

export const list = async (req, res) =>
  sendSuccess(res, await vendors.listVendors(req.valid.query));
export const get = async (req, res) =>
  sendSuccess(res, await vendors.getVendor(req.valid.params.id));
export const create = async (req, res) =>
  sendSuccess(res, await vendors.createVendor(req.user, req.valid.body), 'Vendor created', 201);
export const update = async (req, res) =>
  sendSuccess(
    res,
    await vendors.updateVendor(req.user, req.valid.params.id, req.valid.body),
    'Vendor updated',
  );
export const archive = async (req, res) =>
  sendSuccess(res, await vendors.archiveVendor(req.user, req.valid.params.id), 'Vendor archived');
export const restore = async (req, res) =>
  sendSuccess(res, await vendors.restoreVendor(req.user, req.valid.params.id), 'Vendor restored');
