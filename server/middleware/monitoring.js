import crypto from 'node:crypto';

const metrics = {
  totalRequests: 0,
  totalErrors: 0,
  statusCounts: {},
  routeStats: new Map(),
  recentErrors: [],
};

const MAX_RECENT_ERRORS = 50;

function normalizeRoute(req) {
  const base = req.baseUrl || '';
  const routePath = req.route?.path;
  if (routePath) {
    return `${base}${routePath === '/' ? '' : routePath}` || '/';
  }
  const raw = String(req.originalUrl || req.url || req.path || '/');
  const clean = raw.split('?')[0] || '/';
  return clean.replace(
    /\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/gi,
    '/:id'
  );
}

function recordError(entry) {
  metrics.totalErrors += 1;
  metrics.recentErrors.unshift(entry);
  if (metrics.recentErrors.length > MAX_RECENT_ERRORS) {
    metrics.recentErrors.length = MAX_RECENT_ERRORS;
  }
}

export function requestMonitor(req, res, next) {
  const startedAt = process.hrtime.bigint();
  const incomingId = req.headers['x-request-id'];
  const requestId =
    typeof incomingId === 'string' && incomingId.trim()
      ? incomingId.trim().slice(0, 128)
      : crypto.randomUUID();

  req.requestId = requestId;
  res.setHeader('x-request-id', requestId);

  metrics.totalRequests += 1;

  res.on('finish', () => {
    const durationMs =
      Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const status = res.statusCode;
    const route = normalizeRoute(req);

    metrics.statusCounts[status] = (metrics.statusCounts[status] || 0) + 1;

    const existing = metrics.routeStats.get(route) || {
      route,
      count: 0,
      errors: 0,
      totalMs: 0,
      maxMs: 0,
    };
    existing.count += 1;
    existing.totalMs += durationMs;
    if (durationMs > existing.maxMs) existing.maxMs = durationMs;
    if (status >= 400) existing.errors += 1;
    metrics.routeStats.set(route, existing);

    if (status >= 500) {
      recordError({
        requestId,
        method: req.method,
        route,
        status,
        durationMs: Number(durationMs.toFixed(2)),
        timestamp: new Date().toISOString(),
      });
    }

    console.log(
      JSON.stringify({
        requestId,
        method: req.method,
        route,
        status,
        durationMs: Number(durationMs.toFixed(2)),
      })
    );
  });

  return next();
}

export function getMonitoringSnapshot() {
  const routes = Array.from(metrics.routeStats.values())
    .map((r) => ({
      route: r.route,
      count: r.count,
      errors: r.errors,
      avgMs: r.count ? Number((r.totalMs / r.count).toFixed(2)) : 0,
      maxMs: Number(r.maxMs.toFixed(2)),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 25);

  return {
    totalRequests: metrics.totalRequests,
    totalErrors: metrics.totalErrors,
    statusCounts: { ...metrics.statusCounts },
    routes,
    recentErrors: metrics.recentErrors.slice(0, 10),
  };
}
