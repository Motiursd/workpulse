export function requestLogger(req, _res, next) {
  const start = Date.now();
  req.res?.on?.('finish', () => {
    const ms = Date.now() - start;
    console.log(`[HTTP] ${req.method} ${req.originalUrl} -> ${req.res.statusCode} (${ms}ms)`);
  });
  return next();
}

export function apiNotFound(req, res) {
  return res.status(404).json({
    ok: false,
    error: `Route not found: ${req.method} ${req.originalUrl}`,
    code: 'NOT_FOUND',
    status: 404,
  });
}

export function errorHandler(err, _req, res, _next) {
  const status = Number.isInteger(err?.status)
    ? err.status
    : Number.isInteger(err?.statusCode)
      ? err.statusCode
      : 500;

  const code =
    err?.code ||
    (status === 400
      ? 'BAD_REQUEST'
      : status === 401
        ? 'UNAUTHORIZED'
        : status === 403
          ? 'FORBIDDEN'
          : status === 404
            ? 'NOT_FOUND'
            : 'INTERNAL_ERROR');

  if (status >= 500) {
    console.error('[ErrorHandler]', err);
  }

  return res.status(status).json({
    ok: false,
    error: err?.message || 'Internal server error',
    code,
    status,
    ...(err?.details ? { details: err.details } : {}),
  });
}
