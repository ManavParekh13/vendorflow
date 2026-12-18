import { getHealth, isReady } from '../services/health.service.js';
import { sendError, sendSuccess } from '../utils/response.js';

// Liveness: 200 whenever the process can answer; DB state is reported, not enforced.
export const health = async (req, res) =>
  sendSuccess(
    res,
    await getHealth({ registrationEnabled: req.app.locals.env.REGISTRATION_ENABLED }),
  );

// Readiness: 503 while the database cannot serve requests.
export const ready = async (req, res) =>
  (await isReady())
    ? sendSuccess(res, { status: 'ready' })
    : sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Database unavailable');
