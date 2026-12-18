import { LIMITS } from '../constants/limits.js';

// Non-negative safe integer (money in paise, quantities). Floats and unsafe values are rejected.
export const safeInt = ({ min = 0, max, ...rest } = {}) => ({
  type: Number,
  min,
  ...(max !== undefined && { max }),
  validate: { validator: Number.isSafeInteger, message: '{PATH} must be a safe integer' },
  ...rest,
});

export const text = (extra = {}) => ({
  type: String,
  trim: true,
  minlength: 1,
  maxlength: LIMITS.textMax,
  ...extra,
});
