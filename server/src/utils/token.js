import jwt from 'jsonwebtoken';

const ALGORITHM = 'HS256';
export const TOKEN_TTL_SECONDS = 2 * 60 * 60;

export const signToken = (userId, secret) =>
  jwt.sign({ sub: String(userId) }, secret, { algorithm: ALGORITHM, expiresIn: TOKEN_TTL_SECONDS });

// Pinning the algorithm rejects `alg: none` and other HMAC variants (CR-08).
export const verifyToken = (token, secret) =>
  jwt.verify(token, secret, { algorithms: [ALGORITHM] });
