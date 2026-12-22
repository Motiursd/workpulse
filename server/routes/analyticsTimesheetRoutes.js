import { Router } from 'express';

const router = Router({ mergeParams: true });

// In-memory fallback until wired to PostgreSQL time_entries / timesheets tables
const timesheets = [
  {
    id: 1,
    projectId: 1,
    memberName: 'Motiur',
    taskTitle: 'Workflow Automation Suite',
    date: '2026-12-20',
    hours: 4.5,
    billable: true,
    status: 'approved',
  },
];
let nextId = 2;

// 41. Time Tracking & Timesheets - list
router.get('/timesheets', (req, res) => {
  const rawProjectId = req.params.projectId ?? req.query.projectId;
  let filtered = [...timesheets];

  if (rawProjectId !== undefined) {
    const projectId = Number(rawProjectId);
    if (!Number.isInteger(projectId) || projectId <= 0) {
      return res.status(400).json({ error: 'Valid projectId is required' });
    }
    filtered = filtered.filter((item) => item.projectId === projectId);
  }

  if (req.query.status) {
    filtered = filtered.filter((item) => item.status === String(req.query.status));
  }

  const totalHours = Number(filtered.reduce((sum, item) => sum + item.hours, 0).toFixed(2));
  return res.json({ totalHours, entries: filtered });
});

// 41. Time Tracking & Timesheets - log entry
router.post('/timesheets', (req, res) => {
  const projectId = Number(req.params.projectId ?? req.body.projectId);
  const hours = Number(req.body.hours);
  const memberName = String(req.body.memberName || '').trim();
  const taskTitle = String(req.body.taskTitle || '').trim();
  const date = String(req.body.date || new Date().toISOString().slice(0, 10));
  const billable = req.body.billable !== false;

  if (!Number.isInteger(projectId) || projectId <= 0) {
    return res.status(400).json({ error: 'Valid projectId is required' });
  }
  if (!Number.isFinite(hours) || hours <= 0 || hours > 24) {
    return res.status(400).json({ error: 'hours must be between 0 and 24' });
  }
  if (!memberName || !taskTitle) {
    return res.status(400).json({ error: 'memberName and taskTitle are required' });
  }

  const entry = {
    id: nextId++,
    projectId,
    memberName,
    taskTitle,
    date,
    hours: Number(hours.toFixed(2)),
    billable,
    status: 'submitted',
  };

  timesheets.push(entry);
  return res.status(201).json({ entry });
});

// 41. Time Tracking & Timesheets - approve / reject / draft
router.patch('/timesheets/:id/status', (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body.status || '');
  const allowed = ['draft', 'submitted', 'approved', 'rejected'];

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Valid timesheet id is required' });
  }
  if (!allowed.includes(status)) {
    return res.status(400).json({ error: 'Invalid status value' });
  }

  const entry = timesheets.find((item) => item.id === id);
  if (!entry) {
    return res.status(404).json({ error: 'Timesheet entry not found' });
  }

  entry.status = status;
  return res.json({ entry });
});

export default router;
