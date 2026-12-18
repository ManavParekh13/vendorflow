import { ActivityLog } from '../models/index.js';

// Callers pass an explicit metadata allowlist, never a request body (D-20, CR-12).
export const logActivity = (session, { actorId, action, entityType, entityId, metadata = {} }) =>
  ActivityLog.create([{ actorId, action, entityType, entityId, metadata }], { session });
