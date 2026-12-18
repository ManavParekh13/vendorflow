import { Counter, User } from '../models/index.js';
import { conflict, forbidden, notFound } from '../utils/errors.js';
import { hashPassword } from '../utils/password.js';
import { paginate, searchFilter } from '../utils/query.js';
import { runInTransaction } from '../utils/transaction.js';
import { logActivity } from './activity.service.js';

export function listUsers({ page, limit, q, role, status }) {
  const filter = { ...searchFilter(q, ['name', 'email']) };
  if (role) filter.role = role;
  if (status) filter.status = status;
  return paginate(User, filter, { page, limit });
}

export async function createUser(actor, { name, email, password, role }) {
  if (await User.exists({ email }))
    throw conflict('DUPLICATE', 'A user with this email already exists');
  const passwordHash = await hashPassword(password);
  return runInTransaction(async (session) => {
    const [user] = await User.create([{ name, email, passwordHash, role, status: 'ACTIVE' }], {
      session,
    });
    await logActivity(session, {
      actorId: actor._id,
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: user._id,
      metadata: { email, role },
    });
    return user.toJSON();
  });
}

// Role and status changes serialize on one guard document, so two admins cannot remove each
// other at the same moment and leave no active admin (CR-02).
async function changeUser(actor, targetId, field, value) {
  if (actor._id.equals(targetId)) {
    throw forbidden('SELF_CHANGE_FORBIDDEN', 'You cannot change your own role or status');
  }
  // Create the guard outside the transaction: a duplicate-key race on its first upsert inside a
  // transaction is not retried, whereas a write conflict on an existing document is.
  await Counter.updateOne(
    { _id: 'user-admin-guard' },
    { $setOnInsert: { seq: 0 } },
    { upsert: true },
  ).catch((err) => {
    if (err.code !== 11000) throw err;
  });
  return runInTransaction(async (session) => {
    await Counter.findOneAndUpdate(
      { _id: 'user-admin-guard' },
      { $inc: { seq: 1 } },
      { upsert: true, session },
    );
    const current = await User.findById(actor._id).session(session);
    if (current?.role !== 'ADMIN' || current.status !== 'ACTIVE') throw forbidden();

    const target = await User.findById(targetId).session(session);
    if (!target) throw notFound('User');
    if (target.isDemoAccount) {
      throw forbidden(
        'PROTECTED_ACCOUNT',
        'Demo accounts cannot have their role or status changed',
      );
    }

    const from = target[field];
    target[field] = value;
    await target.save({ session });

    const activeAdmins = await User.countDocuments({ role: 'ADMIN', status: 'ACTIVE' }).session(
      session,
    );
    // Defense in depth: the actor re-read above keeps the actor an active admin, so this only
    // fires if that invariant is ever broken.
    if (activeAdmins === 0) throw conflict('LAST_ADMIN', 'At least one active admin must remain');

    await logActivity(session, {
      actorId: actor._id,
      action: field === 'role' ? 'USER_ROLE_CHANGED' : 'USER_STATUS_CHANGED',
      entityType: 'User',
      entityId: target._id,
      metadata: { from, to: value },
    });
    return target.toJSON();
  });
}

export const changeRole = (actor, id, role) => changeUser(actor, id, 'role', role);
export const changeStatus = (actor, id, status) => changeUser(actor, id, 'status', status);
