import * as authService from '../services/auth.service.js';
import { sendSuccess } from '../utils/response.js';

export async function register(req, res) {
  await authService.register(req.valid.body, {
    registrationEnabled: req.app.locals.env.REGISTRATION_ENABLED,
  });
  sendSuccess(res, null, authService.REGISTRATION_MESSAGE, 202);
}

export async function login(req, res) {
  const result = await authService.login(req.valid.body, {
    jwtSecret: req.app.locals.env.JWT_SECRET,
  });
  sendSuccess(res, result, 'Signed in');
}

// passwordHash is never selected (select: false), so the loaded user is safe to return.
export const me = (req, res) => sendSuccess(res, req.user);

// Tokens are stateless: the client discards its copy (no server revocation; documented).
export const logout = (req, res) => sendSuccess(res, null, 'Signed out');
