import mongoose from 'mongoose';
import { User } from '../models/index.js';
import { forbidden, unauthenticated } from '../utils/errors.js';
import { verifyToken } from '../utils/token.js';

// Every request reloads the user, so deactivation and role changes apply immediately.
export async function authenticate(req, res, next) {
  const [scheme, token] = (req.get('authorization') ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) throw unauthenticated();
  let payload;
  try {
    payload = verifyToken(token, req.app.locals.env.JWT_SECRET);
  } catch {
    throw unauthenticated('Invalid or expired token');
  }
  if (!mongoose.isObjectIdOrHexString(payload.sub))
    throw unauthenticated('Invalid or expired token');
  const user = await User.findById(payload.sub).select('-__v').lean();
  if (!user || user.status !== 'ACTIVE') throw unauthenticated('Account is not active');
  req.user = user;
  next();
}

export const authorize =
  (...roles) =>
  (req, res, next) => {
    if (!roles.includes(req.user.role)) throw forbidden();
    next();
  };
