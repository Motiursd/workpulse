import express from 'express';
import { query } from '../db.js';
import {
  requireAuth,
  requireWorkspaceMember,
  requireWorkspacePermission,
} from '../middleware/rbac.js';

const router = express.Router();

const ALLOWED_TYPES = new Set(['project', 'task', 'doc', 'member']);

function escapeLike(value) {
  return value.replace(/[%_\\]/g, '\\$&');
}

function getRequestedWorkspaceId(req) {
  const headerWs = req.headers?.['x-workspace-id']
    ? String(req.headers['x-workspace-id']).trim()
    : '';
  const queryWs = req.query?.workspaceId
    ? String(req.query.workspaceId).trim()
    : '';

  if (headerWs && queryWs && headerWs !== queryWs) {
    return { conflict: true, workspaceId: null };
  }

  const candidate =
    req.workspaceId ||
    headerWs ||
    queryWs ||
    req.user?.workspaceId ||
    req.user?.workspace_id ||
    null;

  const trimmed = String(candidate || '').trim();
  return { conflict: false, workspaceId: trimmed || null };
}

function mapFallbackResults(req, workspaceId, q, types, limit) {
  const needle = q.toLowerCase();
  const out = [];
  const canReadTeam =
    req.workspaceRole === 'admin' ||
    req.workspaceRole === 'owner' ||
    req.workspaceRole === 'lead' ||
    req.workspaceRole === 'member' ||
    req.workspaceRole === 'viewer';

  if (types.has('project') && req.app?.locals?.projects instanceof Map) {
    for (const [id, p] of req.app.locals.projects.entries()) {
      const ws = p?.workspaceId ?? p?.workspace_id ?? 'ws-default';
      if (String(ws) !== String(workspaceId)) continue;
      const name = String(p?.name || '');
      const desc = String(p?.description || '');
      if (name.toLowerCase().includes(needle) || desc.toLowerCase().includes(needle)) {
        out.push({
          id: String(p?.id ?? id),
          type: 'project',
          title: name || String(id),
          subtitle: p?.status ? `Project · ${p.status}` : 'Project',
          href: `/projects/${encodeURIComponent(String(p?.id ?? id))}`,
        });
      }
    }
  }

  if (types.has('task') && req.app?.locals?.tasks instanceof Map) {
    for (const [id, t] of req.app.locals.tasks.entries()) {
      const ws = t?.workspaceId ?? t?.workspace_id ?? 'ws-default';
      if (String(ws) !== String(workspaceId)) continue;
      const title = String(t?.title || '');
      const desc = String(t?.description || '');
      if (title.toLowerCase().includes(needle) || desc.toLowerCase().includes(needle)) {
        out.push({
          id: String(t?.id ?? id),
          type: 'task',
          title: title || String(id),
          subtitle: t?.status ? `Task · ${t.status}` : 'Task',
          href: `/tasks?highlight=${encodeURIComponent(String(t?.id ?? id))}`,
        });
      }
    }
  }

  if (types.has('member') && canReadTeam && req.app?.locals?.team instanceof Map) {
    for (const [id, m] of req.app.locals.team.entries()) {
      const ws = m?.workspaceId ?? m?.workspace_id ?? 'ws-default';
      if (String(ws) !== String(workspaceId)) continue;
      const name = String(m?.name || '');
      const email = String(m?.email || '');
      if (name.toLowerCase().includes(needle) || email.toLowerCase().includes(needle)) {
        out.push({
          id: String(m?.id ?? id),
          type: 'member',
          title: name || email || String(id),
          subtitle: m?.role ? `${email} · ${m.role}` : email,
          href: `/team?member=${encodeURIComponent(String(m?.id ?? id))}`,
        });
      }
    }
  }

  return out.slice(0, limit);
}

async function safeSearch(label, sql, params) {
  try {
    const res = await query(sql, params);
    return { rows: res.rows || [], failed: false };
  } catch (err) {
    const isSchemaMissing = err?.code === '42P01' || err?.code === '42703';
    if (!isSchemaMissing && process.env.NODE_ENV !== 'test') {
      console.warn(`[Search:${label}] Query failed:`, err?.message || err);
    }
    return { rows: [], failed: !isSchemaMissing };
  }
}

router.use(requireAuth);

// GET /api/search?q=workpulse&limit=8&type=project,task
router.get(
  '/',
  requireWorkspaceMember({ minRole: 'viewer' }),
  requireWorkspacePermission('projects:read'),
  async (req, res) => {
    try {
      const { conflict, workspaceId } = getRequestedWorkspaceId(req);
      if (conflict) {
        return res.status(403).json({ error: 'Workspace ID mismatch between query and header' });
      }
      if (!workspaceId) {
        return res.status(400).json({ error: 'Workspace context required' });
      }

      const q = String(req.query.q || '').trim();
      const rawLimit = Number(req.query.limit || 8);
      const limit = Number.isFinite(rawLimit)
        ? Math.max(1, Math.min(20, Math.floor(rawLimit)))
        : 8;

      const requestedTypes = String(req.query.type || '')
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter((t) => ALLOWED_TYPES.has(t));
      const types = new Set(
        requestedTypes.length > 0 ? requestedTypes : ALLOWED_TYPES
      );

      if (q.length < 2) {
        return res.json({ workspaceId, query: q, results: [] });
      }

      const pattern = `%${escapeLike(q)}%`;
      const perTypeLimit = Math.max(2, Math.min(limit, 8));
      const canSearchMembers =
        types.has('member') &&
        (req.workspaceRole === 'admin' ||
          req.workspaceRole === 'owner' ||
          req.workspaceRole === 'lead' ||
          req.workspaceRole === 'member');

      const [tasksRes, projectsRes, docsRes, membersRes] = await Promise.all([
        types.has('task')
          ? safeSearch(
              'tasks',
              `SELECT t.id, t.title, t.status, t.project_id
               FROM tasks t
               INNER JOIN projects p ON p.id = t.project_id
               WHERE p.workspace_id::text = $1::text
                 AND (
                   t.title ILIKE $2 ESCAPE '\\'
                   OR COALESCE(t.description, '') ILIKE $2 ESCAPE '\\'
                 )
               ORDER BY t.updated_at DESC NULLS LAST, t.id DESC
               LIMIT $3`,
              [workspaceId, pattern, perTypeLimit]
            )
          : Promise.resolve({ rows: [], failed: false }),
        types.has('project')
          ? safeSearch(
              'projects',
              `SELECT id, name, status
               FROM projects
               WHERE workspace_id::text = $1::text
                 AND (
                   name ILIKE $2 ESCAPE '\\'
                   OR COALESCE(description, '') ILIKE $2 ESCAPE '\\'
                 )
               ORDER BY updated_at DESC NULLS LAST, id DESC
               LIMIT $3`,
              [workspaceId, pattern, perTypeLimit]
            )
          : Promise.resolve({ rows: [], failed: false }),
        types.has('doc')
          ? safeSearch(
              'docs',
              `SELECT id, title
               FROM docs
               WHERE workspace_id::text = $1::text
                 AND (
                   title ILIKE $2 ESCAPE '\\'
                   OR COALESCE(content, '') ILIKE $2 ESCAPE '\\'
                 )
               ORDER BY updated_at DESC NULLS LAST, id DESC
               LIMIT $3`,
              [workspaceId, pattern, perTypeLimit]
            )
          : Promise.resolve({ rows: [], failed: false }),
        canSearchMembers
          ? safeSearch(
              'workspace_members',
              `SELECT wm.user_id AS id,
                      COALESCE(tm.name, u.name) AS name,
                      LOWER(COALESCE(tm.email, u.email)) AS email,
                      COALESCE(wm.role, tm.role, 'member') AS role
               FROM workspace_members wm
               LEFT JOIN users u ON u.id = wm.user_id
               LEFT JOIN team_members tm
                 ON tm.workspace_id::text = wm.workspace_id::text
                AND LOWER(tm.email) = LOWER(COALESCE(wm.email, u.email))
               WHERE wm.workspace_id::text = $1::text
                 AND COALESCE(wm.status, 'active') IN ('active', 'Active')
                 AND (
                   COALESCE(tm.name, u.name, '') ILIKE $2 ESCAPE '\\'
                   OR COALESCE(tm.email, u.email, '') ILIKE $2 ESCAPE '\\'
                 )
               ORDER BY name ASC NULLS LAST
               LIMIT $3`,
              [workspaceId, pattern, perTypeLimit]
            )
          : Promise.resolve({ rows: [], failed: false }),
      ]);

      const dbResults = [
        ...projectsRes.rows.map((p) => ({
          id: String(p.id),
          type: 'project',
          title: p.name,
          subtitle: p.status ? `Project · ${p.status}` : 'Project',
          href: `/projects/${encodeURIComponent(String(p.id))}`,
        })),
        ...tasksRes.rows.map((t) => ({
          id: String(t.id),
          type: 'task',
          title: t.title,
          subtitle: t.status ? `Task · ${t.status}` : 'Task',
          href: `/tasks?highlight=${encodeURIComponent(String(t.id))}`,
        })),
        ...docsRes.rows.map((d) => ({
          id: String(d.id),
          type: 'doc',
          title: d.title,
          subtitle: 'Document',
          href: `/docs/${encodeURIComponent(String(d.id))}`,
        })),
        ...membersRes.rows.map((m) => ({
          id: String(m.id),
          type: 'member',
          title: m.name || m.email,
          subtitle: m.role ? `${m.email} · ${m.role}` : m.email,
          href: `/team?member=${encodeURIComponent(String(m.id))}`,
        })),
      ];

      const anyDbFailed =
        tasksRes.failed || projectsRes.failed || docsRes.failed || membersRes.failed;
      const results =
        dbResults.length > 0 || !anyDbFailed
          ? dbResults.slice(0, limit)
          : mapFallbackResults(req, workspaceId, q, types, limit);

      return res.json({ workspaceId, query: q, results });
    } catch (err) {
      console.error('Search error:', err);
      return res.status(500).json({ error: 'Failed to run global search' });
    }
  }
);

export default router;
