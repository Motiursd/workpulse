import { rateLimit } from 'express-rate-limit';

export function createAuthLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      ok: false,
      error: 'Too many authentication attempts. Please try again after 15 minutes.',
      code: 'RATE_LIMITED',
      status: 429,
    },
  });
}

export function createApiLimiter() {
  return rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      ok: false,
      error: 'Too many requests. Please slow down and try again.',
      code: 'RATE_LIMITED',
      status: 429,
    },
  });
}

export function createWriteLimiter() {
  return rateLimit({
    windowMs: 60 * 1000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      ok: false,
      error: 'Too many write requests. Please slow down and try again.',
      code: 'RATE_LIMITED',
      status: 429,
    },
  });
}
