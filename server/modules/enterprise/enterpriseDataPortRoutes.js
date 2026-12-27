import { Router } from 'express';
import {
  requireAuth,
  requireWorkspaceMember,
  requireWorkspacePermission,
} from '../../middleware/rbac.js';

const router = Router({ mergeParams: true });

const recordsByWorkspace = new Map();

function getWorkspaceRecords(workspaceId) {
  const key = String(workspaceId);
  if (!recordsByWorkspace.has(key)) {
    recordsByWorkspace.set(key, []);
  }
  return recordsByWorkspace.get(key);
}

function toCsv(rows) {
  if (!rows.length) return 'id,type,name\n';
  const headers = Object.keys(rows[0]);
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return [
    headers.join(','),
    ...rows.map((r) => headers.map((k) => esc(r[k])).join(',')),
  ].join('\n');
}

router.use(requireAuth, requireWorkspaceMember({ minRole: 'viewer' }));

// 49. Data Export & Import - export workspace snapshot (JSON or CSV)
router.get('/data/export', requireWorkspacePermission('audit:read'), (req, res) => {
  const format = String(req.query.format || 'json').toLowerCase();
  const stored = getWorkspaceRecords(req.workspaceId);
  const rows = stored.length
    ? stored
    : [
        { id: 1, type: 'workspace', name: `Workspace ${req.workspaceId}` },
        { id: 2, type: 'project', name: 'Core Platform' },
      ];

  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="workpulse-export.csv"');
    return res.send(toCsv(rows));
  }

  return res.json({
    workspaceId: req.workspaceId,
    exportedAt: new Date().toISOString(),
    count: rows.length,
    rows,
  });
});

// 49. Data Export & Import - bulk import JSON records
router.post('/data/import', requireWorkspacePermission('settings:manage'), (req, res) => {
  const records = Array.isArray(req.body?.records) ? req.body.records : null;
  if (!records || !records.length) {
    return res.status(400).json({ error: 'records array is required' });
  }

  const stored = getWorkspaceRecords(req.workspaceId);
  const normalized = records.map((item, idx) => ({
    id: item?.id ?? stored.length + idx + 1,
    type: String(item?.type || 'record'),
    name: String(item?.name || '').trim(),
  }));

  if (normalized.some((r) => !r.name)) {
    return res.status(400).json({ error: 'Every imported record requires a name' });
  }

  stored.push(...normalized);
  return res.status(201).json({
    workspaceId: req.workspaceId,
    importedCount: normalized.length,
    totalStored: stored.length,
  });
});

export default router;
