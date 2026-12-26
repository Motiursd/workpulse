import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { ok, fail } from '../management.js';
import { pool } from '../db.js';
import {
  requireAuth,
  requireWorkspaceMember,
  requireWorkspacePermission,
} from '../middleware/rbac.js';

const router = Router();

const PROVIDERS = {
  google_calendar: {
    id: 'google_calendar',
    name: 'Google Calendar',
    category: 'Scheduling',
    description: 'Sync project deadlines and task due dates with team calendars.',
  },
  github: {
    id: 'github',
    name: 'GitHub',
    category: 'Engineering',
    description: 'Link pull requests, commits, and issues to WorkPulse tasks.',
  },
  slack: {
    id: 'slack',
    name: 'Slack',
    category: 'Messaging',
    description: 'Post real-time task status updates and alerts to channels.',
  },
};

const fallbackIntegrations = new Map();
const fallbackLogs = [];

function hasDatabasePool() {
  return Boolean(
    pool &&
      typeof pool.connect === 'function' &&
      typeof pool.query === 'function'
  );
}

function resolveWorkspaceId(req) {
  const ws =
    req.workspaceId ||
    req.headers?.['x-workspace-id'] ||
    req.query?.workspaceId ||
    req.body?.workspaceId ||
    'ws-default';
  return String(ws || '').trim() || 'ws-default';
}

function validateProvider(req, res, next) {
  const provider = String(req.params?.provider || '').trim().toLowerCase();
  if (!PROVIDERS[provider]) {
    return fail(res, 400, 'Unsupported integration provider');
  }
  req.integrationProvider = provider;
  return next();
}

function sanitizeConfig(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const next = {};
  if (raw.webhookUrl) next.webhookUrl = String(raw.webhookUrl).trim();
  if (raw.repo) next.repo = String(raw.repo).trim();
  if (raw.calendarId) next.calendarId = String(raw.calendarId).trim();
  if (raw.channel) next.channel = String(raw.channel).trim();
  return next;
}

async function appendSyncLog(workspaceId, provider, status, summary) {
  const entry = {
    id: randomUUID(),
    workspaceId,
    provider,
    status,
    summary,
    createdAt: new Date().toISOString(),
  };

  if (!hasDatabasePool()) {
    fallbackLogs.unshift(entry);
    if (fallbackLogs.length > 50) fallbackLogs.length = 50;
    return entry;
  }

  try {
    await pool.query(
      `INSERT INTO integration_sync_logs (id, workspace_id, provider, status, summary, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [entry.id, workspaceId, provider, status, summary, entry.createdAt]
    );
  } catch (err) {
    if (err?.code !== '42P01') throw err;
  }
  return entry;
}

router.use(requireAuth, requireWorkspaceMember({ minRole: 'viewer' }));

// GET /api/integrations
router.get(
  '/',
  requireWorkspacePermission('projects:read'),
  async (req, res) => {
    try {
      const workspaceId = resolveWorkspaceId(req);
      const stateByProvider = new Map();

      if (!hasDatabasePool()) {
        for (const [key, val] of fallbackIntegrations.entries()) {
          if (key.startsWith(`${workspaceId}:`)) {
            stateByProvider.set(val.provider, val);
          }
        }
      } else {
        try {
          const rowsRes = await pool.query(
            `SELECT provider, status, config, last_synced_at, updated_at
             FROM workspace_integrations
             WHERE workspace_id = $1`,
            [workspaceId]
          );
          for (const row of rowsRes.rows || []) {
            stateByProvider.set(row.provider, {
              provider: row.provider,
              status: row.status,
              config: row.config || {},
              lastSyncedAt: row.last_synced_at || null,
              updatedAt: row.updated_at || null,
            });
          }
        } catch (err) {
          if (err?.code !== '42P01') throw err;
        }
      }

      const items = Object.values(PROVIDERS).map((meta) => {
        const saved = stateByProvider.get(meta.id);
        return {
          ...meta,
          status: saved?.status || 'disconnected',
          config: saved?.config || {},
          lastSyncedAt: saved?.lastSyncedAt || null,
          updatedAt: saved?.updatedAt || null,
        };
      });

      let logs = [];
      if (!hasDatabasePool()) {
        logs = fallbackLogs.filter((l) => l.workspaceId === workspaceId).slice(0, 15);
      } else {
        try {
          const logRes = await pool.query(
            `SELECT id, provider, status, summary, created_at
             FROM integration_sync_logs
             WHERE workspace_id = $1
             ORDER BY created_at DESC
             LIMIT 15`,
            [workspaceId]
          );
          logs = (logRes.rows || []).map((r) => ({
            id: r.id,
            provider: r.provider,
            status: r.status,
            summary: r.summary,
            createdAt: r.created_at,
          }));
        } catch (err) {
          if (err?.code !== '42P01') throw err;
        }
      }

      return ok(res, 'Integrations fetched', { workspaceId, items, logs });
    } catch (err) {
      return fail(res, 500, err?.message || 'Failed to load integrations');
    }
  }
);

// POST /api/integrations/:provider/connect
router.post(
  '/:provider/connect',
  validateProvider,
  requireWorkspacePermission('team:manage'),
  async (req, res) => {
    try {
      const workspaceId = resolveWorkspaceId(req);
      const provider = req.integrationProvider;
      const config = sanitizeConfig(req.body?.config ?? req.body);
      const nowIso = new Date().toISOString();

      if (!hasDatabasePool()) {
        const record = {
          workspaceId,
          provider,
          status: 'connected',
          config,
          lastSyncedAt: null,
          updatedAt: nowIso,
        };
        fallbackIntegrations.set(`${workspaceId}:${provider}`, record);
        await appendSyncLog(workspaceId, provider, 'ok', 'Connected integration');
        return ok(res, 'Integration connected', record);
      }

      await pool.query(
        `INSERT INTO workspace_integrations (workspace_id, provider, status, config, updated_at)
         VALUES ($1, $2, 'connected', $3::jsonb, $4)
         ON CONFLICT (workspace_id, provider)
         DO UPDATE SET status = 'connected', config = EXCLUDED.config, updated_at = EXCLUDED.updated_at`,
        [workspaceId, provider, JSON.stringify(config), nowIso]
      );

      await appendSyncLog(workspaceId, provider, 'ok', 'Connected integration');
      return ok(res, 'Integration connected', {
        workspaceId,
        provider,
        status: 'connected',
        config,
        updatedAt: nowIso,
      });
    } catch (err) {
      return fail(res, 500, err?.message || 'Failed to connect integration');
    }
  }
);

// POST /api/integrations/:provider/disconnect
router.post(
  '/:provider/disconnect',
  validateProvider,
  requireWorkspacePermission('team:manage'),
  async (req, res) => {
    try {
      const workspaceId = resolveWorkspaceId(req);
      const provider = req.integrationProvider;
      const nowIso = new Date().toISOString();

      if (!hasDatabasePool()) {
        const key = `${workspaceId}:${provider}`;
        const existing = fallbackIntegrations.get(key) || { workspaceId, provider, config: {} };
        const record = { ...existing, status: 'disconnected', updatedAt: nowIso };
        fallbackIntegrations.set(key, record);
        await appendSyncLog(workspaceId, provider, 'ok', 'Disconnected integration');
        return ok(res, 'Integration disconnected', record);
      }

      await pool.query(
        `INSERT INTO workspace_integrations (workspace_id, provider, status, config, updated_at)
         VALUES ($1, $2, 'disconnected', '{}'::jsonb, $3)
         ON CONFLICT (workspace_id, provider)
         DO UPDATE SET status = 'disconnected', updated_at = EXCLUDED.updated_at`,
        [workspaceId, provider, nowIso]
      );

      await appendSyncLog(workspaceId, provider, 'ok', 'Disconnected integration');
      return ok(res, 'Integration disconnected', {
        workspaceId,
        provider,
        status: 'disconnected',
        updatedAt: nowIso,
      });
    } catch (err) {
      return fail(res, 500, err?.message || 'Failed to disconnect integration');
    }
  }
);

// POST /api/integrations/:provider/sync
router.post(
  '/:provider/sync',
  validateProvider,
  requireWorkspacePermission('team:manage'),
  async (req, res) => {
    try {
      const workspaceId = resolveWorkspaceId(req);
      const provider = req.integrationProvider;
      const nowIso = new Date().toISOString();
      const summary = `Synced ${PROVIDERS[provider].name} metadata for ${workspaceId}`;

      if (!hasDatabasePool()) {
        const key = `${workspaceId}:${provider}`;
        const existing = fallbackIntegrations.get(key);
        if (!existing || existing.status !== 'connected') {
          return fail(res, 400, 'Integration is not connected');
        }
        const updated = { ...existing, lastSyncedAt: nowIso, updatedAt: nowIso };
        fallbackIntegrations.set(key, updated);
        const log = await appendSyncLog(workspaceId, provider, 'ok', summary);
        return ok(res, 'Sync completed', { integration: updated, log });
      }

      const checkRes = await pool.query(
        `SELECT status FROM workspace_integrations
         WHERE workspace_id = $1 AND provider = $2 LIMIT 1`,
        [workspaceId, provider]
      );
      if (!checkRes.rows.length || checkRes.rows[0].status !== 'connected') {
        return fail(res, 400, 'Integration is not connected');
      }

      await pool.query(
        `UPDATE workspace_integrations
         SET last_synced_at = $3, updated_at = $3
         WHERE workspace_id = $1 AND provider = $2`,
        [workspaceId, provider, nowIso]
      );

      const log = await appendSyncLog(workspaceId, provider, 'ok', summary);
      return ok(res, 'Sync completed', {
        workspaceId,
        provider,
        lastSyncedAt: nowIso,
        log,
      });
    } catch (err) {
      return fail(res, 500, err?.message || 'Failed to sync integration');
    }
  }
);

export default router;
