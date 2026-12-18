export class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const badRequest = (message, code = 'VALIDATION_ERROR') => new AppError(400, code, message);
export const unauthenticated = (message = 'Authentication required') =>
  new AppError(401, 'UNAUTHENTICATED', message);
export const forbidden = (code = 'FORBIDDEN', message = 'You do not have permission to do this') =>
  new AppError(403, code, message);
export const notFound = (what = 'Resource') => new AppError(404, 'NOT_FOUND', `${what} not found`);
export const conflict = (code, message) => new AppError(409, code, message);
export const unprocessable = (code, message) => new AppError(422, code, message);

// Startup misconfiguration: the process must exit, never serve requests.
export class ConfigError extends Error {
  code = 'CONFIG_ERROR';
  constructor(message) {
    super(`CONFIG_ERROR: ${message}`);
  }
}
