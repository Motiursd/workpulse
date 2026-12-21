import { Router } from 'express';
import { requireAuth } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const skillsStore = [];
const assignmentsStore = [];

function normalizeSkill(name) {
  return String(name || '').trim().toLowerCase();
}

function computeMatchScore(userSkills, requiredSkills) {
  const reqList = Array.isArray(requiredSkills)
    ? requiredSkills
        .map((s) => ({
          skillName: normalizeSkill(s.skillName ?? s.name ?? s),
          minLevel: Math.min(5, Math.max(1, Number(s.minLevel ?? s.level ?? 3) || 3)),
        }))
        .filter((s) => s.skillName)
    : [];

  if (reqList.length === 0) return 100;

  let totalScore = 0;
  for (const reqSkill of reqList) {
    const found = userSkills.find((u) => u.skillName === reqSkill.skillName);
    if (!found) continue;
    const ratio = Math.min(1, found.proficiencyLevel / reqSkill.minLevel);
    totalScore += ratio * (100 / reqList.length);
  }

  return Number(totalScore.toFixed(1));
}

router.get('/skills', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const userId = String(req.query?.userId || '').trim();

  const data = skillsStore.filter((s) => {
    if (workspaceId && String(s.workspaceId) !== workspaceId) return false;
    if (userId && String(s.userId) !== userId) return false;
    return true;
  });

  return res.json({ data });
});

router.post('/skills', requireAuth, (req, res) => {
  const workspaceId = String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim();
  const userId = String(req.body?.userId || req.user?.id || '').trim();
  const skillName = normalizeSkill(req.body?.skillName ?? req.body?.name);
  const proficiencyLevel = Math.min(
    5,
    Math.max(1, Number.parseInt(String(req.body?.proficiencyLevel ?? req.body?.level ?? '3'), 10) || 3)
  );
  const verified = Boolean(req.body?.verified);

  if (!userId || !skillName) {
    return res.status(400).json({ error: 'userId and skillName are required.' });
  }

  const existing = skillsStore.find(
    (s) => s.workspaceId === workspaceId && s.userId === userId && s.skillName === skillName
  );
  const now = new Date().toISOString();

  if (existing) {
    existing.proficiencyLevel = proficiencyLevel;
    existing.verified = verified;
    existing.updatedAt = now;
    return res.json({ data: existing });
  }

  const record = {
    id: `sk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    workspaceId,
    userId,
    skillName,
    proficiencyLevel,
    verified,
    updatedAt: now,
  };

  skillsStore.push(record);
  return res.status(201).json({ data: record });
});

router.get('/recommend', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || 'default').trim();
  const rawSkills = String(req.query?.skills || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const byUser = new Map();
  for (const s of skillsStore) {
    if (workspaceId && s.workspaceId !== workspaceId) continue;
    if (!byUser.has(s.userId)) byUser.set(s.userId, []);
    byUser.get(s.userId).push(s);
  }

  const recommendations = [...byUser.entries()]
    .map(([userId, userSkills]) => ({
      userId,
      matchScore: computeMatchScore(userSkills, rawSkills),
      skills: userSkills,
    }))
    .sort((a, b) => b.matchScore - a.matchScore);

  return res.json({ data: recommendations });
});

router.get('/assignments', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const projectId = String(req.params?.projectId || req.query?.projectId || '').trim();

  const data = assignmentsStore.filter((a) => {
    if (workspaceId && String(a.workspaceId) !== workspaceId) return false;
    if (projectId && String(a.projectId || '') !== projectId) return false;
    return true;
  });

  return res.json({ data });
});

router.post('/assignments', requireAuth, (req, res) => {
  const assignedBy = String(req.user?.id || 'anonymous').trim();
  const workspaceId = String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim();
  const projectId = req.params?.projectId ?? req.body?.projectId ?? null;
  const taskId = String(req.body?.taskId || `task_${Date.now()}`).trim();
  const taskTitle = String(req.body?.taskTitle || req.body?.title || '').trim();
  const assignedUserId = String(req.body?.assignedUserId || req.body?.userId || '').trim();
  const requiredSkills = Array.isArray(req.body?.requiredSkills) ? req.body.requiredSkills : [];

  if (!taskTitle || !assignedUserId) {
    return res.status(400).json({ error: 'taskTitle and assignedUserId are required.' });
  }

  const userSkills = skillsStore.filter(
    (s) => s.workspaceId === workspaceId && s.userId === assignedUserId
  );
  const matchScore = computeMatchScore(userSkills, requiredSkills);

  const record = {
    id: `asg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    workspaceId,
    projectId,
    taskId,
    taskTitle,
    requiredSkills,
    assignedUserId,
    matchScore,
    assignedBy,
    assignedAt: new Date().toISOString(),
  };

  assignmentsStore.push(record);
  return res.status(201).json({ data: record });
});

router.delete('/assignments/:assignmentId', requireAuth, (req, res) => {
  const id = String(req.params.assignmentId || '').trim();
  const idx = assignmentsStore.findIndex((a) => a.id === id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Assignment not found.' });
  }

  const [removed] = assignmentsStore.splice(idx, 1);
  return res.json({ data: removed });
});

export default router;
