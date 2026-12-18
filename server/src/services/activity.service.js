import { ActivityLog } from '../models/index.js';
import { paginate } from '../utils/query.js';

// Callers pass an explicit metadata allowlist, never a request body (D-20, CR-12).
export const logActivity = (session, { actorId, action, entityType, entityId, metadata = {} }) =>
  ActivityLog.create([{ actorId, action, entityType, entityId, metadata }], { session });

// The user directory is admin-only (AUTH-11), so user emails in log metadata are too (audit F-02).
// The stored entry is unchanged; only what non-admins are served is trimmed.
export const forViewer = (viewer, logs) =>
  viewer.role === 'ADMIN'
    ? logs
    : logs.map((log) => {
        if (log.entityType !== 'User' || !log.metadata?.email) return log;
        const metadata = { ...log.metadata };
        delete metadata.email;
        return { ...log, metadata };
      });

// Read-only audit view, newest first. The actor is shown as name and role only (D-20).
export async function listActivityLogs(
  viewer,
  { page, limit, entityType, entityId, actorId, action },
) {
  const filter = {};
  if (entityType) filter.entityType = entityType;
  if (entityId) filter.entityId = entityId;
  if (actorId) filter.actorId = actorId;
  if (action) filter.action = action;
  const result = await paginate(ActivityLog, filter, {
    page,
    limit,
    populate: { path: 'actorId', select: 'name role' },
  });
  return { ...result, items: forViewer(viewer, result.items) };
}
