import { Router } from 'express';
import { requireAuth } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const meetingNotesStore = [];
const workloadStore = [];

function extractMeetingInsights(transcript, participants) {
  const sentences = String(transcript || '')
    .split(/[\r\n.!?]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const keyPoints = sentences.slice(0, 4);
  if (keyPoints.length === 0) {
    keyPoints.push('Sync completed with no raw transcript lines provided.');
  }

  const actionItems = sentences
    .filter((line) => /\b(todo|action|fix|ship|review|deploy|check|follow up|assign)\b/i.test(line))
    .slice(0, 6)
    .map((text, idx) => ({
      id: `act_${idx + 1}`,
      owner: participants[idx % participants.length] || 'team',
      task: text,
      status: 'open',
    }));

  if (actionItems.length === 0) {
    actionItems.push({
      id: 'act_1',
      owner: participants[0] || 'team',
      task: `Follow up on ${keyPoints[0]}`,
      status: 'open',
    });
  }

  return { keyPoints, actionItems };
}

function analyzeTeamWorkload(members) {
  const normalized = (Array.isArray(members) ? members : []).map((m, i) => ({
    userId: String(m.userId || `member_${i + 1}`).trim(),
    assignedPoints: Math.max(0, Number(m.assignedPoints) || 0),
    capacityPoints: Math.max(1, Number(m.capacityPoints) || 20),
  }));

  if (normalized.length === 0) {
    return {
      overloadedMembers: [],
      balanceScore: 100,
      recommendations: ['Add member load data to compute team balance.'],
    };
  }

  const ratios = normalized.map((m) => ({
    ...m,
    utilizationPct: Math.round((m.assignedPoints / m.capacityPoints) * 100),
  }));

  const overloadedMembers = ratios.filter((m) => m.utilizationPct > 90);
  const underutilized = ratios.filter((m) => m.utilizationPct < 55);

  const avg = ratios.reduce((acc, m) => acc + m.utilizationPct, 0) / ratios.length;
  const variance =
    ratios.reduce((acc, m) => acc + (m.utilizationPct - avg) ** 2, 0) / ratios.length;
  const balanceScore = Math.max(10, Math.min(100, Math.round(100 - Math.sqrt(variance) * 0.85)));

  const recommendations = [];
  if (overloadedMembers.length > 0 && underutilized.length > 0) {
    recommendations.push(
      `Rebalance tasks from ${overloadedMembers.map((m) => m.userId).join(', ')} to ${underutilized
        .map((m) => m.userId)
        .join(', ')}.`
    );
  } else if (overloadedMembers.length > 0) {
    recommendations.push('Defer non-urgent scope or extend sprint ETA for overloaded members.');
  } else {
    recommendations.push('Workload distribution is balanced across active members.');
  }

  return {
    members: ratios,
    overloadedMembers: overloadedMembers.map((m) => m.userId),
    balanceScore,
    recommendations,
  };
}

router.get('/meetings', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const data = meetingNotesStore.filter((m) =>
    !workspaceId ? true : m.workspaceId === workspaceId
  );
  return res.json({ data });
});

router.post('/meetings/generate', requireAuth, (req, res) => {
  const meetingTitle = String(req.body?.meetingTitle || 'Team Sync').trim();
  const transcript = String(req.body?.transcript || '').trim();
  if (!transcript) {
    return res.status(400).json({ error: 'transcript is required.' });
  }

  const participants = Array.isArray(req.body?.participants)
    ? req.body.participants.map((p) => String(p).trim()).filter(Boolean)
    : [];

  const insights = extractMeetingInsights(transcript, participants);

  const record = {
    id: `notes_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    workspaceId: String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim(),
    meetingTitle,
    participants,
    ...insights,
    createdBy: String(req.user?.id || 'anonymous').trim(),
    createdAt: new Date().toISOString(),
  };

  meetingNotesStore.unshift(record);
  return res.status(201).json({ data: record });
});

router.get('/workloads', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const data = workloadStore.filter((w) =>
    !workspaceId ? true : w.workspaceId === workspaceId
  );
  return res.json({ data });
});

router.post('/workloads/analyze', requireAuth, (req, res) => {
  const workspaceId = String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim();
  const projectId = req.body?.projectId ? String(req.body.projectId).trim() : null;
  const analysis = analyzeTeamWorkload(req.body?.members);

  const record = {
    id: `wl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    workspaceId,
    projectId,
    ...analysis,
    createdBy: String(req.user?.id || 'anonymous').trim(),
    createdAt: new Date().toISOString(),
  };

  workloadStore.unshift(record);
  return res.status(201).json({ data: record });
});

export default router;
