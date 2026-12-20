import { forbidden } from '../errors.js';

const auditLogs = [];
const MAX_AUDIT_LOGS = 500;

export function recordAuditLog({
  actorId = null,
  actorEmail = null,
  action,
  resourceType,
  resourceId = null,
  requestId = null,
  meta = {},
}) {
  const entry = {
    timestamp: new Date().toISOString(),
    requestId,
    actorId,
    actorEmail,
    action,
    resourceType,
    resourceId,
    meta,
  };

  auditLogs.push(entry);
  if (auditLogs.length > MAX_AUDIT_LOGS) {
    auditLogs.shift();
  }

  if (process.env.NODE_ENV !== 'test') {
    console.log('[Audit]', JSON.stringify(entry));
  }

  return entry;
}

export function getAuditLogs(limit = 100) {
  return auditLogs.slice(-Math.max(1, Math.min(limit, MAX_AUDIT_LOGS)));
}

export function verifySameOriginForCookieAuth(allowedOrigins = []) {
  return (req, _res, next) => {
    const method = String(req.method || '').toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      return next();
    }

    const hasCookie = Boolean(req.headers?.cookie);
    const origin = String(req.headers?.origin || '').trim();

    if (!hasCookie || !origin) {
      return next();
    }

    if (allowedOrigins.includes(origin)) {
      return next();
    }

    return next(forbidden('Cross-site request blocked by CSRF protection.'));
  };
}

export function sanitizeText(value) {
  if (typeof value !== 'string') return value;
  return value
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .trim();
}

export function sanitizePayload(req, _res, next) {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    for (const [key, val] of Object.entries(req.body)) {
      if (typeof val === 'string' && key !== 'password' && key !== 'newPassword') {
        req.body[key] = sanitizeText(val);
      }
    }
  }
  return next();
}
