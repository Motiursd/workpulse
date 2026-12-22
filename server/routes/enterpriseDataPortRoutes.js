import { Router } from 'express';

const router = Router({ mergeParams: true });

const importedRecords = [];

function toCsv(rows) {
  if (!rows.length) return 'id,type,name\n';
  const headers = Object.keys(rows[0]);
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return [
    headers.join(','),
    ...rows.map((r) => headers.map((k) => esc(r[k])).join(',')),
  ].join('\n');
}

// 49. Data Export & Import - export workspace snapshot (JSON or CSV)
router.get('/data/export', (req, res) => {
  const format = String(req.query.format || 'json').toLowerCase();
  const rows = importedRecords.length
    ? importedRecords
    : [
        { id: 1, type: 'workspace', name: 'WorkPulse HQ' },
        { id: 2, type: 'project', name: 'Core Platform' },
      ];

  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="workpulse-export.csv"');
    return res.send(toCsv(rows));
  }

  return res.json({ exportedAt: new Date().toISOString(), count: rows.length, rows });
});

// 49. Data Export & Import - bulk import JSON records
router.post('/data/import', (req, res) => {
  const records = Array.isArray(req.body.records) ? req.body.records : null;
  if (!records || !records.length) {
    return res.status(400).json({ error: 'records array is required' });
  }

  const normalized = records.map((item, idx) => ({
    id: item.id ?? importedRecords.length + idx + 1,
    type: String(item.type || 'record'),
    name: String(item.name || '').trim(),
  }));

  if (normalized.some((r) => !r.name)) {
    return res.status(400).json({ error: 'Every imported record requires a name' });
  }

  importedRecords.push(...normalized);
  return res.status(201).json({ importedCount: normalized.length, totalStored: importedRecords.length });
});

export default router;
