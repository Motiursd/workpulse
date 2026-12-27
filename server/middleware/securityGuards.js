import { forbidden } from '../errors.js';
import { query } from '../db.js';

const DEFAULT_AUDIT_LIMIT = 100;
const MAX_AUDIT_LIMIT = 500;

async function persistAuditLogToDb(entry) {
  try {
    await query(
      `INSERT INTO audit_logs (
         request_id, actor_id, actor_email, action, resource_type, resource_id, meta, created_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::timestamptz)`,
      [
        entry.requestId,
        entry.actorId,
        entry.actorEmail,
        entry.action,
        entry.resourceType,
        entry.resourceId,
        JSON.stringify(entry.meta || {}),
        entry.timestamp,
      ]
    );
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') {
      console.warn('[Audit DB] Failed to persist audit log:', err?.message || err);
    }
  }
}

export function recordAuditLog(reqOrEntry, maybeEntry = null) {
  const isReqFirst =
    reqOrEntry &&
    typeof reqOrEntry === 'object' &&
    'headers' in reqOrEntry &&
    maybeEntry &&
    typeof maybeEntry === 'object';

  const req = isReqFirst ? reqOrEntry : null;
  const payload = isReqFirst ? maybeEntry : reqOrEntry || {};

  const entry = {
    timestamp: new Date().toISOString(),
    requestId:
      payload.requestId ??
      req?.headers?.['x-request-id'] ??
      req?.requestId ??
      null,
    actorId: payload.actorId ?? null,
    actorEmail: payload.actorEmail ?? null,
    action: payload.action,
    resourceType: payload.resourceType,
    resourceId: payload.resourceId ?? null,
    meta: payload.meta ?? {},
  };

  if (process.env.NODE_ENV !== 'test') {
    console.log('[Audit]', JSON.stringify(entry));
  }

  void persistAuditLogToDb(entry);

  return entry;
}

export async function getAuditLogs(limit = DEFAULT_AUDIT_LIMIT) {
  const safeLimit = Math.max(
    1,
    Math.min(Number(limit) || DEFAULT_AUDIT_LIMIT, MAX_AUDIT_LIMIT)
  );
  const res = await query(
    `SELECT id, request_id, actor_id, actor_email, action, resource_type, resource_id, meta, created_at
     FROM audit_logs
     ORDER BY created_at DESC, id DESC
     LIMIT $1`,
    [safeLimit]
  );
  return res.rows.reverse();
}

export function verifySameOriginForCookieAuth(allowedOrigins = []) {
  const normalizedAllowed = new Set(
    (Array.isArray(allowedOrigins) ? allowedOrigins : [])
      .map((o) => String(o || '').trim().replace(/\/+$/, ''))
      .filter(Boolean)
  );

  return (req, _res, next) => {
    if (process.env.NODE_ENV === 'test') {
      return next();
    }

    const method = String(req.method || '').toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      return next();
    }

    const authHeader = String(req.headers?.authorization || '').trim();
    if (authHeader.toLowerCase().startsWith('bearer ')) {
      return next();
    }

    const hasCookie = Boolean(req.headers?.cookie);
    const origin = String(req.headers?.origin || '')
      .trim()
      .replace(/\/+$/, '');

    if (!hasCookie || !origin) {
      return next();
    }

    if (normalizedAllowed.has(origin)) {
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
