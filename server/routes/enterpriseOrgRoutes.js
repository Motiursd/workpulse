import { Router } from 'express';

const router = Router({ mergeParams: true });

const organization = {
  id: 1,
  name: 'WorkPulse Enterprise',
  legalName: 'WorkPulse Technologies Ltd.',
  domain: 'workpulse.io',
  region: 'ap-south-1',
  departments: [
    { id: 1, name: 'Engineering', lead: 'Motiur' },
    { id: 2, name: 'Platform & DevOps', lead: 'Abrar' },
  ],
  members: [
    { id: 1, name: 'Motiur', role: 'owner', department: 'Engineering', status: 'active' },
    { id: 2, name: 'Abrar', role: 'admin', department: 'Platform & DevOps', status: 'active' },
  ],
};
let nextDepartmentId = 3;

// 45. Organization Management - read profile & structure
router.get('/organization', (req, res) => {
  return res.json({ organization });
});

// 45. Organization Management - update profile
router.patch('/organization', (req, res) => {
  if (req.body.name !== undefined) {
    const name = String(req.body.name).trim();
    if (!name) return res.status(400).json({ error: 'Organization name cannot be empty' });
    organization.name = name;
  }
  if (req.body.legalName !== undefined) {
    organization.legalName = String(req.body.legalName).trim();
  }
  if (req.body.domain !== undefined) {
    organization.domain = String(req.body.domain).trim();
  }
  if (req.body.region !== undefined) {
    organization.region = String(req.body.region).trim();
  }

  return res.json({ organization });
});

// 45. Organization Management - list members
router.get('/organization/members', (req, res) => {
  return res.json({ members: organization.members });
});

// 45. Organization Management - add department
router.post('/organization/departments', (req, res) => {
  const name = String(req.body.name || '').trim();
  const lead = String(req.body.lead || 'Unassigned').trim();
  if (!name) {
    return res.status(400).json({ error: 'Department name is required' });
  }

  const department = { id: nextDepartmentId++, name, lead };
  organization.departments.push(department);
  return res.status(201).json({ department });
});

export default router;
