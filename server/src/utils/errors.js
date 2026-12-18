export class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// Startup misconfiguration: the process must exit, never serve requests.
export class ConfigError extends Error {
  code = 'CONFIG_ERROR';
  constructor(message) {
    super(`CONFIG_ERROR: ${message}`);
  }
}
