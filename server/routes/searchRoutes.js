import express from 'express';
import { query } from '../db.js';

const router = express.Router();

function escapeLike(value) {
  return value.replace(/[%_\\]/g, '\\$&');
}

async function safeSearch(label, sql, params) {
  try {
    const res = await query(sql, params);
    return res.rows || [];
  } catch (err) {
    if (err?.code !== '42P01' && process.env.NODE_ENV !== 'test') {
      console.warn(`[Search:${label}] Query failed:`, err?.message || err);
    }
    return [];
  }
}

// GET /api/search?q=workpulse&limit=8
router.get('/', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const rawLimit = Number(req.query.limit || 8);
    const limit = Number.isFinite(rawLimit)
      ? Math.max(1, Math.min(20, Math.floor(rawLimit)))
      : 8;

    if (q.length < 2) {
      return res.json({ query: q, results: [] });
    }

    const pattern = `%${escapeLike(q)}%`;
    const perTypeLimit = Math.max(2, Math.min(limit, 8));

    const [tasks, projects, docs, members] = await Promise.all([
      safeSearch(
        'tasks',
        `SELECT id, title, status, project_id
         FROM tasks
         WHERE title ILIKE $1 ESCAPE '\\'
            OR COALESCE(description, '') ILIKE $1 ESCAPE '\\'
         ORDER BY updated_at DESC NULLS LAST, id DESC
         LIMIT $2`,
        [pattern, perTypeLimit]
      ),
      safeSearch(
        'projects',
        `SELECT id, name, status
         FROM projects
         WHERE name ILIKE $1 ESCAPE '\\'
            OR COALESCE(description, '') ILIKE $1 ESCAPE '\\'
         ORDER BY updated_at DESC NULLS LAST, id DESC
         LIMIT $2`,
        [pattern, perTypeLimit]
      ),
      safeSearch(
        'docs',
        `SELECT id, title
         FROM docs
         WHERE title ILIKE $1 ESCAPE '\\'
            OR COALESCE(content, '') ILIKE $1 ESCAPE '\\'
         ORDER BY updated_at DESC NULLS LAST, id DESC
         LIMIT $2`,
        [pattern, perTypeLimit]
      ),
      safeSearch(
        'users',
        `SELECT id, name, email, role
         FROM users
         WHERE name ILIKE $1 ESCAPE '\\'
            OR email ILIKE $1 ESCAPE '\\'
         ORDER BY name ASC
         LIMIT $2`,
        [pattern, perTypeLimit]
      ),
    ]);

    const results = [
      ...projects.map((p) => ({
        id: String(p.id),
        type: 'project',
        title: p.name,
        subtitle: p.status ? `Project · ${p.status}` : 'Project',
        href: `/projects/${encodeURIComponent(String(p.id))}`,
      })),
      ...tasks.map((t) => ({
        id: String(t.id),
        type: 'task',
        title: t.title,
        subtitle: t.status ? `Task · ${t.status}` : 'Task',
        href: `/tasks?highlight=${encodeURIComponent(String(t.id))}`,
      })),
      ...docs.map((d) => ({
        id: String(d.id),
        type: 'doc',
        title: d.title,
        subtitle: 'Document',
        href: `/docs/${encodeURIComponent(String(d.id))}`,
      })),
      ...members.map((m) => ({
        id: String(m.id),
        type: 'member',
        title: m.name || m.email,
        subtitle: m.role ? `${m.email} · ${m.role}` : m.email,
        href: `/team?member=${encodeURIComponent(String(m.id))}`,
      })),
    ].slice(0, limit);

    return res.json({ query: q, results });
  } catch (err) {
    console.error('Search error:', err);
    return res.status(500).json({ message: 'Failed to run global search' });
  }
});

export default router;
