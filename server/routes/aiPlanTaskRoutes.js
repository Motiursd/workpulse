import { Router } from 'express';
import { requireAuth } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const plansStore = [];
const assignmentsStore = [];

function buildPlanMilestones(goal, durationWeeks) {
  const weeks = Math.max(1, Math.min(52, Number(durationWeeks) || 4));
  const phases = [
    { title: 'Scope & Architecture', focus: 'Requirements, schema, and API contracts' },
    { title: 'Core Implementation', focus: 'Primary endpoints, UI panels, and state flow' },
    { title: 'Integration & Hardening', focus: 'Validation, permissions, and edge cases' },
    { title: 'QA & Release', focus: 'Automated tests, build check, and deployment' },
  ];

  return phases.map((phase, index) => {
    const startWeek = Math.max(1, Math.floor((index * weeks) / phases.length) + 1);
    const endWeek = Math.max(startWeek, Math.floor(((index + 1) * weeks) / phases.length));
    return {
      id: `ms_${index + 1}`,
      title: `${phase.title} — ${goal.slice(0, 48)}`,
      focus: phase.focus,
      weekRange: `W${startWeek}-W${endWeek}`,
    };
  });
}

function scoreCandidate(member, requiredSkills) {
  const memberSkills = new Set(
    (Array.isArray(member.skills) ? member.skills : []).map((s) => String(s).toLowerCase())
  );
  const req = requiredSkills.map((s) => s.toLowerCase());
  const matched = req.filter((s) => memberSkills.has(s));
  const skillRatio = req.length > 0 ? matched.length / req.length : 0.6;
  const load = Math.max(0, Math.min(100, Number(member.currentLoadPct) || 0));
  const availabilityBonus = (100 - load) / 100;
  const score = Math.max(
    15,
    Math.min(99, Math.round(skillRatio * 65 + availabilityBonus * 35))
  );

  return {
    userId: String(member.userId || '').trim(),
    score,
    matchedSkills: matched,
    currentLoadPct: load,
  };
}

router.get('/plans', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const data = plansStore.filter((p) => (!workspaceId ? true : p.workspaceId === workspaceId));
  return res.json({ data });
});

router.post('/plans/generate', requireAuth, (req, res) => {
  const goal = String(req.body?.goal || '').trim();
  if (!goal) {
    return res.status(400).json({ error: 'goal is required.' });
  }

  const workspaceId = String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim();
  const projectId = req.body?.projectId ? String(req.body.projectId).trim() : null;
  const durationWeeks = Number(req.body?.durationWeeks) || 4;
  const milestones = buildPlanMilestones(goal, durationWeeks);

  const record = {
    id: `plan_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    workspaceId,
    projectId,
    goal,
    durationWeeks,
    milestones,
    createdBy: String(req.user?.id || 'anonymous').trim(),
    createdAt: new Date().toISOString(),
  };

  plansStore.unshift(record);
  return res.status(201).json({ data: record });
});

router.get('/assignments', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const data = assignmentsStore.filter((a) =>
    !workspaceId ? true : a.workspaceId === workspaceId
  );
  return res.json({ data });
});

router.post('/assignments/recommend', requireAuth, (req, res) => {
  const taskTitle = String(req.body?.taskTitle || '').trim();
  if (!taskTitle) {
    return res.status(400).json({ error: 'taskTitle is required.' });
  }

  const requiredSkills = Array.isArray(req.body?.requiredSkills)
    ? req.body.requiredSkills.map((s) => String(s).trim()).filter(Boolean)
    : String(req.body?.requiredSkills || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

  const candidates = Array.isArray(req.body?.candidates) ? req.body.candidates : [];
  const normalizedCandidates =
    candidates.length > 0
      ? candidates
      : [
          { userId: 'member_1', skills: ['react', 'node', 'sql'], currentLoadPct: 45 },
          { userId: 'member_2', skills: ['api', 'testing', 'devops'], currentLoadPct: 60 },
        ];

  const ranked = normalizedCandidates
    .map((c) => scoreCandidate(c, requiredSkills))
    .filter((c) => c.userId)
    .sort((a, b) => b.score - a.score);

  const best = ranked[0] || {
    userId: 'unassigned',
    score: 20,
    matchedSkills: [],
    currentLoadPct: 0,
  };

  const record = {
    id: `ai_assign_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    workspaceId: String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim(),
    projectId: req.body?.projectId ? String(req.body.projectId).trim() : null,
    taskTitle,
    requiredSkills,
    recommendedUserId: best.userId,
    confidenceScore: best.score,
    rationale: `Matched ${best.matchedSkills.length}/${requiredSkills.length || 1} skills at ${best.currentLoadPct}% load.`,
    candidates: ranked,
    createdBy: String(req.user?.id || 'anonymous').trim(),
    createdAt: new Date().toISOString(),
  };

  assignmentsStore.unshift(record);
  return res.status(201).json({ data: record });
});

export default router;
