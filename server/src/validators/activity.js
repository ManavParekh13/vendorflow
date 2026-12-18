import { z } from 'zod';
import { ENTITY_TYPES } from '../constants/enums.js';
import { objectId, pagination } from './common.js';

export const listActivityQuery = z.strictObject({
  ...pagination,
  entityType: z.enum(ENTITY_TYPES).optional(),
  entityId: objectId.optional(),
  actorId: objectId.optional(),
  action: z
    .string()
    .regex(/^[A-Z_]{1,50}$/)
    .optional(),
});
