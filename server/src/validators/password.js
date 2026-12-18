import { z } from 'zod';
import { LIMITS } from '../constants/limits.js';

// bcrypt ignores bytes past 72, so the limit is in UTF-8 bytes, not characters (CR-04).
export const passwordSchema = z
  .string()
  .min(LIMITS.passwordMinChars, `must be at least ${LIMITS.passwordMinChars} characters`)
  .refine(
    (v) => Buffer.byteLength(v, 'utf8') <= LIMITS.passwordMaxBytes,
    `must be at most ${LIMITS.passwordMaxBytes} bytes`,
  );
