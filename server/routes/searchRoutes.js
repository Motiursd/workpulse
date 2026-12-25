import express from 'express';
import { query } from '../db.js';

const router = express.Router();

const ALLOWED_TYPES = new Set(['project', 'task', 'doc', 'member']);

function escapeLike(value) {
  return value.replace(/[%_\\]/g, '\\$&');
}

function mapFallbackResults(req, q, types, limit) {
  const needle = q.toLowerCase();
  const out = [];

  if (types.has('project') && req.app?.locals?.projects instanceof Map) {
    for (const [id, p] of req.app.locals.projects.entries()) {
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

  if (types.has('member') && req.app?.locals?.team instanceof Map) {
    for (const [id, m] of req.app.locals.team.entries()) {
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
    if (err?.code !== '42P01' && process.env.NODE_ENV !== 'test') {
      console.warn(`[Search:${label}] Query failed:`, err?.message || err);
    }
    return { rows: [], failed: err?.code !== '42P01' };
  }
}

// GET /api/search?q=workpulse&limit=8&type=project,task
router.get('/', async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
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
      return res.json({ query: q, results: [] });
    }

    const pattern = `%${escapeLike(q)}%`;
    const perTypeLimit = Math.max(2, Math.min(limit, 8));

    const [tasksRes, projectsRes, docsRes, membersRes] = await Promise.all([
      types.has('task')
        ? safeSearch(
            'tasks',
            `SELECT id, title, status, project_id
             FROM tasks
             WHERE title ILIKE $1 ESCAPE '\\'
                OR COALESCE(description, '') ILIKE $1 ESCAPE '\\'
             ORDER BY updated_at DESC NULLS LAST, id DESC
             LIMIT $2`,
            [pattern, perTypeLimit]
          )
        : Promise.resolve({ rows: [], failed: false }),
      types.has('project')
        ? safeSearch(
            'projects',
            `SELECT id, name, status
             FROM projects
             WHERE name ILIKE $1 ESCAPE '\\'
                OR COALESCE(description, '') ILIKE $1 ESCAPE '\\'
             ORDER BY updated_at DESC NULLS LAST, id DESC
             LIMIT $2`,
            [pattern, perTypeLimit]
          )
        : Promise.resolve({ rows: [], failed: false }),
      types.has('doc')
        ? safeSearch(
            'docs',
            `SELECT id, title
             FROM docs
             WHERE title ILIKE $1 ESCAPE '\\'
                OR COALESCE(content, '') ILIKE $1 ESCAPE '\\'
             ORDER BY updated_at DESC NULLS LAST, id DESC
             LIMIT $2`,
            [pattern, perTypeLimit]
          )
        : Promise.resolve({ rows: [], failed: false }),
      types.has('member')
        ? safeSearch(
            'users',
            `SELECT id, name, email, role
             FROM users
             WHERE name ILIKE $1 ESCAPE '\\'
                OR email ILIKE $1 ESCAPE '\\'
             ORDER BY name ASC
             LIMIT $2`,
            [pattern, perTypeLimit]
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
        : mapFallbackResults(req, q, types, limit);

    return res.json({ query: q, results });
  } catch (err) {
    console.error('Search error:', err);
    return res.status(500).json({ error: 'Failed to run global search' });
  }
});

export default router;
