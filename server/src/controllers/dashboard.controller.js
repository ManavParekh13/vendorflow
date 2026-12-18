import { listActivityLogs } from '../services/activity.service.js';
import { getProcurementTrends, getSummary } from '../services/dashboard.service.js';
import { sendSuccess } from '../utils/response.js';

export const summary = async (req, res) => sendSuccess(res, await getSummary());
export const trends = async (req, res) => sendSuccess(res, await getProcurementTrends());
export const activity = async (req, res) =>
  sendSuccess(res, await listActivityLogs(req.valid.query));
