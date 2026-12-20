import { AppError } from '../utils/errors.js';
import { sendError } from '../utils/response.js';

export const notFound = (req, res) => sendError(res, 404, 'NOT_FOUND', 'Route not found');

// eslint-disable-next-line no-unused-vars -- Express identifies error handlers by arity.
export function errorHandler(err, req, res, next) {
  if (err instanceof AppError) return sendError(res, err.status, err.code, err.message);
  // Unique index race that passed the service's own checks.
  if (err.code === 11000)
    return sendError(res, 409, 'DUPLICATE', 'A record with this value already exists');
  if (err.name === 'CastError') return sendError(res, 400, 'INVALID_ID', 'Invalid identifier');
  // body-parser errors (malformed JSON, oversized body) are client errors: 400 per SPECIFICATION.md §8.
  if (err.expose && err.status >= 400 && err.status < 500) {
    return sendError(res, 400, 'VALIDATION_ERROR', err.message);
  }
  req.log.error({ err }, 'unhandled error');
  return sendError(res, 500, 'INTERNAL_ERROR', 'Something went wrong');
}
