import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const templateStore = [
  {
    id: 'tpl_scrum_starter',
    name: 'Agile Sprint Starter',
    category: 'software',
    description: 'Standard two-week sprint with planning, build, QA, and release tasks.',
    defaultDurationDays: 14,
    isPublic: true,
    blueprint: {
      milestones: ['Sprint Planning', 'Code Freeze', 'Release Sign-off'],
      tasks: ['Setup API & DB', 'Implement Core UI', 'Write Integration Tests'],
    },
  },
];

router.get('/', requireAuth, (req, res) => {
  const category = String(req.query?.category || '').trim().toLowerCase();
  const list = category
    ? templateStore.filter((t) => String(t.category || '').toLowerCase() === category)
    : templateStore;
  return res.json({ data: list });
});

router.post('/', requireAuth, requireAdmin, (req, res) => {
  const name = String(req.body?.name || '').trim();
  const category = String(req.body?.category || 'general').trim();
  const description = String(req.body?.description || '').trim();
  const defaultDurationDays = Math.max(
    1,
    Number.parseInt(req.body?.defaultDurationDays ?? req.body?.default_duration_days ?? '14', 10) || 14
  );
  const blueprint =
    req.body?.blueprint && typeof req.body.blueprint === 'object'
      ? req.body.blueprint
      : { milestones: [], tasks: [] };
  const isPublic = Boolean(req.body?.isPublic ?? req.body?.is_public ?? false);

  if (!name) {
    return res.status(400).json({ error: 'Template name is required.' });
  }

  const record = {
    id: `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    workspaceId: req.params?.workspaceId ?? null,
    createdBy: req.user?.id ?? null,
    name,
    category,
    description,
    defaultDurationDays,
    blueprint,
    isPublic,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  templateStore.push(record);
  return res.status(201).json({ data: record });
});

router.post('/:templateId/instantiate', requireAuth, requireAdmin, (req, res) => {
  const templateId = String(req.params.templateId || '').trim();
  const tpl = templateStore.find((t) => t.id === templateId);
  if (!tpl) {
    return res.status(404).json({ error: 'Template not found.' });
  }

  const projectName = String(req.body?.projectName || tpl.name).trim();
  const startDateRaw = String(req.body?.startDate || new Date().toISOString()).trim();
  const startMs = Date.parse(startDateRaw);
  const safeStartMs = Number.isNaN(startMs) ? Date.now() : startMs;
  const endMs = safeStartMs + (tpl.defaultDurationDays || 14) * 86400000;

  return res.status(201).json({
    data: {
      templateId: tpl.id,
      projectDraft: {
        name: projectName,
        description: tpl.description,
        startDate: new Date(safeStartMs).toISOString(),
        targetEndDate: new Date(endMs).toISOString(),
        status: 'active',
      },
      milestones: Array.isArray(tpl.blueprint?.milestones) ? tpl.blueprint.milestones : [],
      tasks: Array.isArray(tpl.blueprint?.tasks) ? tpl.blueprint.tasks : [],
    },
  });
});

router.delete('/:templateId', requireAuth, requireAdmin, (req, res) => {
  const templateId = String(req.params.templateId || '').trim();
  const idx = templateStore.findIndex((t) => t.id === templateId);
  if (idx === -1) {
    return res.status(404).json({ error: 'Template not found.' });
  }
  const [removed] = templateStore.splice(idx, 1);
  return res.json({ data: removed });
});

export default router;
