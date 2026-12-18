import { badRequest } from '../utils/errors.js';

const describe = (error, part) =>
  error.issues.map((i) => `${i.path.join('.') || part}: ${i.message}`).join('; ');

// Parses params, query and body with strict Zod schemas; results go to req.valid
// (Express 5 makes req.query read-only). Unknown fields fail with 400.
export const validate = (schemas) => (req, res, next) => {
  req.valid = {};
  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part] ?? {});
    if (!result.success) {
      throw badRequest(describe(result.error, part), part === 'params' ? 'INVALID_ID' : undefined);
    }
    req.valid[part] = result.data;
  }
  next();
};
