import crypto from 'crypto';

const metrics = {
  startedAt: Date.now(),
  totalRequests: 0,
  statusCounts: new Map(),
};

export function requestMonitor(req, res, next) {
  const requestId =
    String(req.headers['x-request-id'] || '').trim() || crypto.randomUUID();
  const start = Date.now();

  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  res.on('finish', () => {
    const durationMs = Date.now() - start;
    const status = res.statusCode;

    metrics.totalRequests += 1;
    metrics.statusCounts.set(status, (metrics.statusCounts.get(status) || 0) + 1);

    const logPayload = {
      level: status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info',
      requestId,
      method: req.method,
      path: req.originalUrl,
      status,
      durationMs,
    };

    if (status >= 500) {
      console.error('[Monitor]', JSON.stringify(logPayload));
    } else if (process.env.NODE_ENV !== 'test') {
      console.log('[Monitor]', JSON.stringify(logPayload));
    }
  });

  return next();
}

export function getMonitoringSnapshot() {
  const byStatus = {};
  for (const [code, count] of metrics.statusCounts.entries()) {
    byStatus[code] = count;
  }

  return {
    uptimeSeconds: Math.floor((Date.now() - metrics.startedAt) / 1000),
    totalRequests: metrics.totalRequests,
    byStatus,
  };
}
