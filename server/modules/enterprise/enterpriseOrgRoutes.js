import { Router } from 'express';
import {
  requireAuth,
  requireWorkspaceMember,
  requireWorkspacePermission,
} from '../../middleware/rbac.js';

const router = Router({ mergeParams: true });

const orgByWorkspace = new Map();

function createDefaultOrg(workspaceId) {
  return {
    id: 1,
    workspaceId: String(workspaceId),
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
    nextDepartmentId: 3,
  };
}

function getWorkspaceOrg(workspaceId) {
  const key = String(workspaceId);
  if (!orgByWorkspace.has(key)) {
    orgByWorkspace.set(key, createDefaultOrg(key));
  }
  return orgByWorkspace.get(key);
}

function serializeOrg(org) {
  const { nextDepartmentId: _ignored, ...safeOrg } = org;
  return safeOrg;
}

router.use(requireAuth, requireWorkspaceMember());

// 45. Organization Management - read profile & structure
router.get('/organization', requireWorkspacePermission('team:read'), (req, res) => {
  const org = getWorkspaceOrg(req.workspaceId);
  return res.json({ organization: serializeOrg(org) });
});

// 45. Organization Management - update profile
router.patch('/organization', requireWorkspacePermission('settings:manage'), (req, res) => {
  const org = getWorkspaceOrg(req.workspaceId);
  const body = req.body || {};

  if (body.name !== undefined) {
    const name = String(body.name).trim();
    if (!name) return res.status(400).json({ error: 'Organization name cannot be empty' });
    org.name = name;
  }
  if (body.legalName !== undefined) {
    org.legalName = String(body.legalName).trim();
  }
  if (body.domain !== undefined) {
    org.domain = String(body.domain).trim();
  }
  if (body.region !== undefined) {
    org.region = String(body.region).trim();
  }

  return res.json({ organization: serializeOrg(org) });
});

// 45. Organization Management - list members
router.get('/organization/members', requireWorkspacePermission('team:read'), (req, res) => {
  const org = getWorkspaceOrg(req.workspaceId);
  return res.json({ members: org.members });
});

// 45. Organization Management - add department
router.post('/organization/departments', requireWorkspacePermission('team:manage'), (req, res) => {
  const org = getWorkspaceOrg(req.workspaceId);
  const body = req.body || {};
  const name = String(body.name || '').trim();
  const lead = String(body.lead || 'Unassigned').trim();

  if (!name) {
    return res.status(400).json({ error: 'Department name is required' });
  }

  const department = { id: org.nextDepartmentId++, name, lead };
  org.departments.push(department);
  return res.status(201).json({ department });
});

export default router;
