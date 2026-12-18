import { z } from 'zod';
import { email, name } from './common.js';
import { passwordSchema } from './password.js';

// Strict: a `role` or `status` field on registration is a 400, never silently dropped (D-04).
export const registerBody = z.strictObject({ name, email, password: passwordSchema });

// No policy check at login: an old password that predates a policy change must still fail as 401.
export const loginBody = z.strictObject({ email, password: z.string().min(1).max(1_000) });
