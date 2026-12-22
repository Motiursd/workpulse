import { Router } from 'express';

const router = Router({ mergeParams: true });

const workspaces = [
  { id: 1, name: 'WorkPulse HQ', slug: 'workpulse-hq', plan: 'enterprise', isDefault: true },
];
let nextWorkspaceId = 2;
let activeWorkspaceId = 1;

// 44. Multi-Workspace Support - list & active workspace
router.get('/workspaces', (req, res) => {
  return res.json({ activeWorkspaceId, workspaces });
});

// 44. Multi-Workspace Support - create workspace
router.post('/workspaces', (req, res) => {
  const name = String(req.body.name || '').trim();
  if (!name) {
    return res.status(400).json({ error: 'Workspace name is required' });
  }

  const slug =
    String(req.body.slug || name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || `workspace-${nextWorkspaceId}`;

  const workspace = {
    id: nextWorkspaceId++,
    name,
    slug,
    plan: String(req.body.plan || 'pro'),
    isDefault: false,
  };

  workspaces.push(workspace);
  return res.status(201).json({ workspace });
});

// 44. Multi-Workspace Support - switch active workspace
router.post('/workspaces/:id/switch', (req, res) => {
  const id = Number(req.params.id);
  const found = workspaces.find((w) => w.id === id);
  if (!found) {
    return res.status(404).json({ error: 'Workspace not found' });
  }

  activeWorkspaceId = id;
  return res.json({ activeWorkspaceId, workspace: found });
});

export default router;
