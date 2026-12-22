import { Router } from 'express';

const router = Router({ mergeParams: true });

const ALLOWED_METRICS = new Set([
  'burndown',
  'velocity',
  'cost',
  'utilization',
  'timesheets',
  'billable_hours',
]);

const ALLOWED_GROUP_BY = new Set(['project', 'sprint', 'member', 'date', 'status']);

const savedReports = [
  {
    id: 1,
    projectId: 1,
    name: 'Weekly Sprint & Cost Snapshot',
    metrics: ['velocity', 'cost', 'billable_hours'],
    groupBy: 'sprint',
    dateRange: { from: '2026-12-01', to: '2026-12-22' },
    createdAt: '2026-12-20T10:00:00.000Z',
  },
];
let nextReportId = 2;

function buildSampleRows(report) {
  return report.metrics.map((metric, idx) => ({
    reportId: report.id,
    reportName: report.name,
    projectId: report.projectId,
    groupBy: report.groupBy,
    metric,
    value: (idx + 1) * 25,
    from: report.dateRange.from,
    to: report.dateRange.to,
  }));
}

function toCsv(rows) {
  if (!rows.length) return '';
  const headers = Object.keys(rows[0]);
  const escape = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const lines = [
    headers.join(','),
    ...rows.map((row) => headers.map((key) => escape(row[key])).join(',')),
  ];
  return lines.join('\n');
}

// 43. Custom Report Builder - list saved reports
router.get('/reports', (req, res) => {
  const rawProjectId = req.params.projectId ?? req.query.projectId;
  let reports = [...savedReports];

  if (rawProjectId !== undefined) {
    const projectId = Number(rawProjectId);
    if (!Number.isInteger(projectId) || projectId <= 0) {
      return res.status(400).json({ error: 'Valid projectId is required' });
    }
    reports = reports.filter((item) => item.projectId === projectId);
  }

  return res.json({ reports });
});

// 43. Custom Report Builder - create report config
router.post('/reports', (req, res) => {
  const projectId = Number(req.params.projectId ?? req.body.projectId ?? 1);
  const name = String(req.body.name || '').trim();
  const groupBy = String(req.body.groupBy || 'sprint');
  const metrics = Array.isArray(req.body.metrics)
    ? req.body.metrics.map((m) => String(m))
    : [];

  if (!Number.isInteger(projectId) || projectId <= 0) {
    return res.status(400).json({ error: 'Valid projectId is required' });
  }
  if (!name) {
    return res.status(400).json({ error: 'Report name is required' });
  }
  if (!metrics.length || metrics.some((m) => !ALLOWED_METRICS.has(m))) {
    return res.status(400).json({ error: 'One or more valid metrics are required' });
  }
  if (!ALLOWED_GROUP_BY.has(groupBy)) {
    return res.status(400).json({ error: 'Invalid groupBy value' });
  }

  const report = {
    id: nextReportId++,
    projectId,
    name,
    metrics,
    groupBy,
    dateRange: {
      from: String(req.body.dateRange?.from || '2026-12-01'),
      to: String(req.body.dateRange?.to || new Date().toISOString().slice(0, 10)),
    },
    createdAt: new Date().toISOString(),
  };

  savedReports.push(report);
  return res.status(201).json({ report });
});

// 43. Custom Report Builder - export JSON or CSV
router.get('/reports/:id/export', (req, res) => {
  const id = Number(req.params.id);
  const format = String(req.query.format || 'json').toLowerCase();

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Valid report id is required' });
  }

  const report = savedReports.find((item) => item.id === id);
  if (!report) {
    return res.status(404).json({ error: 'Report not found' });
  }

  const rows = buildSampleRows(report);

  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="report-${id}.csv"`);
    return res.send(toCsv(rows));
  }

  return res.json({ report, rows });
});

// 43. Custom Report Builder - delete report config
router.delete('/reports/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Valid report id is required' });
  }

  const index = savedReports.findIndex((item) => item.id === id);
  if (index === -1) {
    return res.status(404).json({ error: 'Report not found' });
  }

  const [deleted] = savedReports.splice(index, 1);
  return res.json({ deleted });
});

export default router;
