export function apiNotFound(req, res) {
  return res.status(404).json({
    ok: false,
    success: false,
    error: `Route not found: ${req.method} ${req.originalUrl}`,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
    code: 'NOT_FOUND',
    status: 404,
  });
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      ok: false,
      success: false,
      error: 'Invalid JSON',
      message: 'Invalid JSON',
      code: 'INVALID_JSON',
      status: 400,
    });
  }

  const status = Number.isInteger(err?.status)
    ? err.status
    : Number.isInteger(err?.statusCode)
      ? err.statusCode
      : 500;

  const code =
    err?.code ||
    (status === 413
      ? 'PAYLOAD_TOO_LARGE'
      : status === 400
        ? 'BAD_REQUEST'
        : 'INTERNAL_ERROR');

  if (status >= 500) {
    console.error('[ErrorHandler]', err);
  }

  const message =
    status >= 500 ? 'Internal server error' : err?.message || 'Request failed';

  return res.status(status).json({
    ok: false,
    success: false,
    error: message,
    message,
    code,
    status,
    ...(err?.details ? { details: err.details } : {}),
  });
}