import { User } from '../models/index.js';
import { AppError, forbidden } from '../utils/errors.js';
import { getDummyHash, hashPassword, verifyPassword } from '../utils/password.js';
import { signToken } from '../utils/token.js';

export const REGISTRATION_MESSAGE =
  'If the details are valid, the account has been created and is awaiting administrator approval.';

// Same response whether or not the email exists, so registration cannot enumerate accounts (CR-06).
export async function register({ name, email, password }, { registrationEnabled }) {
  if (!registrationEnabled) throw forbidden('REGISTRATION_DISABLED', 'Registration is disabled');
  const passwordHash = await hashPassword(password);
  if (await User.exists({ email })) return;
  try {
    await User.create({
      name,
      email,
      passwordHash,
      role: 'PROCUREMENT_OFFICER',
      status: 'PENDING',
    });
  } catch (err) {
    if (err.code !== 11000) throw err; // a concurrent registration won; same generic outcome
  }
}

export async function login({ email, password }, { jwtSecret }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const valid = await verifyPassword(password, user?.passwordHash ?? (await getDummyHash()));
  if (!user || !valid) throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  // Account state is revealed only to someone who proved the password (CR-07).
  if (user.status === 'PENDING') throw forbidden('ACCOUNT_PENDING', 'Account is awaiting approval');
  if (user.status === 'DEACTIVATED')
    throw forbidden('ACCOUNT_DEACTIVATED', 'Account is deactivated');
  return { token: signToken(user._id, jwtSecret), user: user.toJSON() };
}
