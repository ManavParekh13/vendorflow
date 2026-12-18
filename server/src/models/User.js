import mongoose from 'mongoose';
import { ROLES, USER_STATUSES } from '../constants/enums.js';
import { text } from './fields.js';

const userSchema = new mongoose.Schema(
  {
    name: text({ required: true }),
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true },
    status: { type: String, enum: USER_STATUSES, default: 'PENDING' },
    isDemoAccount: { type: Boolean, default: false },
  },
  {
    timestamps: true,
    toJSON: {
      versionKey: false,
      transform: (doc, ret) => {
        delete ret.passwordHash;
        return ret;
      },
    },
  },
);

export const User = mongoose.model('User', userSchema);
