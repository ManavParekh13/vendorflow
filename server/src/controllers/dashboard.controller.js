import { listActivityLogs } from '../services/activity.service.js';
import { getProcurementTrends, getSummary } from '../services/dashboard.service.js';
import { sendSuccess } from '../utils/response.js';

export const summary = async (req, res) => sendSuccess(res, await getSummary(req.user));
export const trends = async (req, res) => sendSuccess(res, await getProcurementTrends());
export const activity = async (req, res) =>
  sendSuccess(res, await listActivityLogs(req.user, req.valid.query));
