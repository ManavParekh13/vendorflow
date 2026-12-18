import { z } from 'zod';
import { ROLES } from '../constants/enums.js';
import { email, name, pagination, searchQuery } from './common.js';
import { passwordSchema } from './password.js';

export const listUsersQuery = z.strictObject({
  ...pagination,
  q: searchQuery,
  role: z.enum(ROLES).optional(),
  status: z.enum(['PENDING', 'ACTIVE', 'DEACTIVATED']).optional(),
});

export const createUserBody = z.strictObject({
  name,
  email,
  password: passwordSchema,
  role: z.enum(ROLES),
});

export const roleBody = z.strictObject({ role: z.enum(ROLES) });

// PENDING is only ever set by registration (BUSINESS_RULES.md §6).
export const statusBody = z.strictObject({ status: z.enum(['ACTIVE', 'DEACTIVATED']) });
