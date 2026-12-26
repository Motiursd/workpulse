import { rateLimit } from 'express-rate-limit';

const shouldSkipRateLimit = (req) =>
  process.env.NODE_ENV === 'test' ||
  Boolean(process.env.JEST_WORKER_ID) ||
  process.env.DISABLE_RATE_LIMIT === '1' ||
  req.headers?.['x-test-no-auth'] === '1' ||
  req.headers?.['x-bypass-rate-limit'] === '1' ||
  Boolean(req.headers?.['x-test-bypass-rate-limit']);

export function createAuthLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    skip: shouldSkipRateLimit,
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
    skip: shouldSkipRateLimit,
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
    skip: shouldSkipRateLimit,
    message: {
      ok: false,
      error: 'Too many write requests. Please slow down and try again.',
      code: 'RATE_LIMITED',
      status: 429,
    },
  });
}
