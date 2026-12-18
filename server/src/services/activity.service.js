import { ActivityLog } from '../models/index.js';
import { paginate } from '../utils/query.js';

// Callers pass an explicit metadata allowlist, never a request body (D-20, CR-12).
export const logActivity = (session, { actorId, action, entityType, entityId, metadata = {} }) =>
  ActivityLog.create([{ actorId, action, entityType, entityId, metadata }], { session });

// Read-only audit view, newest first. The actor is shown as name and role only (D-20).
export const listActivityLogs = ({ page, limit, entityType, entityId, actorId, action }) => {
  const filter = {};
  if (entityType) filter.entityType = entityType;
  if (entityId) filter.entityId = entityId;
  if (actorId) filter.actorId = actorId;
  if (action) filter.action = action;
  return paginate(ActivityLog, filter, {
    page,
    limit,
    populate: { path: 'actorId', select: 'name role' },
  });
};
