import { randomUUID } from 'node:crypto';
import { fail } from '../management.js';

export function requestLogger(req, res, next) {
  const requestId = randomUUID();
  const start = performance.now();
  res.set('X-Request-Id', requestId);

  res.once('close', () => {
    const route = req.route?.path;
    console.log(JSON.stringify({
      time: new Date().toISOString(),
      event: 'http_request',
      requestId,
      method: req.method,
      route: typeof route === 'string' ? route : 'unmatched',
      status: res.writableFinished ? res.statusCode : null,
      durationMs: Math.round(performance.now() - start)
    }));
  });

  next();
}

export function apiNotFound(req, res) {
  return fail(res, 404, 'API route not found');
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err.status === 413) return fail(res, 413, 'Request body too large');
  if (err.status === 415) return fail(res, 415, 'Unsupported encoding');
  if (err.status === 400) return fail(res, 400, 'Invalid request');

  return fail(res, 500, 'Internal server error');
}