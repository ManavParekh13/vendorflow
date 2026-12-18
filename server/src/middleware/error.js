import { AppError } from '../utils/errors.js';
import { sendError } from '../utils/response.js';

export const notFound = (req, res) => sendError(res, 404, 'NOT_FOUND', 'Route not found');

// eslint-disable-next-line no-unused-vars -- Express identifies error handlers by arity.
export function errorHandler(err, req, res, next) {
  if (err instanceof AppError) return sendError(res, err.status, err.code, err.message);
  // body-parser errors (malformed JSON, oversized body) are client errors.
  if (err.expose && err.status >= 400 && err.status < 500) {
    return sendError(res, err.status, 'VALIDATION_ERROR', err.message);
  }
  req.log.error({ err }, 'unhandled error');
  return sendError(res, 500, 'INTERNAL_ERROR', 'Something went wrong');
}
