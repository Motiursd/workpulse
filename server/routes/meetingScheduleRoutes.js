import { Router } from 'express';
import { requireAuth } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const meetingsStore = [];
const attendeesStore = new Map();

function normalizeStatus(status) {
  const s = String(status || 'scheduled').trim().toLowerCase();
  const allowed = new Set(['scheduled', 'cancelled', 'completed']);
  return allowed.has(s) ? s : 'scheduled';
}

function normalizeRsvp(rsvp) {
  const r = String(rsvp || 'pending').trim().toLowerCase();
  const allowed = new Set(['pending', 'accepted', 'declined', 'tentative']);
  return allowed.has(r) ? r : 'pending';
}

function attachAttendees(meeting) {
  return {
    ...meeting,
    attendees: attendeesStore.get(meeting.id) || [],
  };
}

router.get('/', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const projectId = String(req.params?.projectId || req.query?.projectId || '').trim();
  const status = String(req.query?.status || '').trim().toLowerCase();

  const data = meetingsStore
    .filter((m) => {
      if (workspaceId && String(m.workspaceId || '') !== workspaceId) return false;
      if (projectId && String(m.projectId || '') !== projectId) return false;
      if (status && m.status !== status) return false;
      return true;
    })
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
    .map(attachAttendees);

  return res.json({ data });
});

router.post('/', requireAuth, (req, res) => {
  const organizerId = String(req.user?.id || 'anonymous').trim();
  const title = String(req.body?.title || '').trim();
  const agenda = String(req.body?.agenda || '').trim();
  const meetingUrl = String(req.body?.meetingUrl || req.body?.meeting_url || '').trim();
  const startsAtRaw = String(req.body?.startsAt || req.body?.starts_at || '').trim();
  const endsAtRaw = String(req.body?.endsAt || req.body?.ends_at || '').trim();
  const timezone = String(req.body?.timezone || 'Asia/Dhaka').trim();
  const workspaceId = String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim();
  const projectId = req.params?.projectId ?? req.body?.projectId ?? null;

  if (!title || !startsAtRaw || !endsAtRaw) {
    return res.status(400).json({ error: 'title, startsAt, and endsAt are required.' });
  }

  const startMs = Date.parse(startsAtRaw);
  const endMs = Date.parse(endsAtRaw);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    return res.status(400).json({ error: 'endsAt must be later than startsAt.' });
  }

  const now = new Date().toISOString();
  const id = `mtg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const meeting = {
    id,
    workspaceId,
    projectId,
    organizerId,
    title,
    agenda,
    meetingUrl,
    startsAt: new Date(startMs).toISOString(),
    endsAt: new Date(endMs).toISOString(),
    timezone,
    status: 'scheduled',
    createdAt: now,
    updatedAt: now,
  };

  meetingsStore.push(meeting);

  const rawAttendees = Array.isArray(req.body?.attendeeIds) ? req.body.attendeeIds : [];
  const attendeeMap = new Map();
  attendeeMap.set(organizerId, {
    userId: organizerId,
    rsvpStatus: 'accepted',
    respondedAt: now,
  });

  for (const rawId of rawAttendees) {
    const uid = String(rawId || '').trim();
    if (uid && !attendeeMap.has(uid)) {
      attendeeMap.set(uid, {
        userId: uid,
        rsvpStatus: 'pending',
        respondedAt: null,
      });
    }
  }

  attendeesStore.set(id, [...attendeeMap.values()]);
  return res.status(201).json({ data: attachAttendees(meeting) });
});

router.patch('/:meetingId', requireAuth, (req, res) => {
  const meetingId = String(req.params.meetingId || '').trim();
  const meeting = meetingsStore.find((m) => m.id === meetingId);
  if (!meeting) {
    return res.status(404).json({ error: 'Meeting not found.' });
  }

  if (typeof req.body?.title === 'string' && req.body.title.trim()) {
    meeting.title = req.body.title.trim();
  }
  if (typeof req.body?.agenda === 'string') {
    meeting.agenda = req.body.agenda.trim();
  }
  if (typeof req.body?.meetingUrl === 'string' || typeof req.body?.meeting_url === 'string') {
    meeting.meetingUrl = String(req.body?.meetingUrl ?? req.body?.meeting_url).trim();
  }
  if (req.body?.status) {
    meeting.status = normalizeStatus(req.body.status);
  }

  const nextStart = req.body?.startsAt ?? req.body?.starts_at;
  const nextEnd = req.body?.endsAt ?? req.body?.ends_at;
  if (nextStart || nextEnd) {
    const sMs = Date.parse(String(nextStart || meeting.startsAt));
    const eMs = Date.parse(String(nextEnd || meeting.endsAt));
    if (Number.isNaN(sMs) || Number.isNaN(eMs) || eMs <= sMs) {
      return res.status(400).json({ error: 'endsAt must be later than startsAt.' });
    }
    meeting.startsAt = new Date(sMs).toISOString();
    meeting.endsAt = new Date(eMs).toISOString();
  }

  meeting.updatedAt = new Date().toISOString();
  return res.json({ data: attachAttendees(meeting) });
});

router.post('/:meetingId/rsvp', requireAuth, (req, res) => {
  const meetingId = String(req.params.meetingId || '').trim();
  const meeting = meetingsStore.find((m) => m.id === meetingId);
  if (!meeting) {
    return res.status(404).json({ error: 'Meeting not found.' });
  }

  const userId = String(req.body?.userId || req.user?.id || 'anonymous').trim();
  const rsvpStatus = normalizeRsvp(req.body?.rsvpStatus ?? req.body?.status);
  const now = new Date().toISOString();

  const list = attendeesStore.get(meetingId) || [];
  const existing = list.find((a) => a.userId === userId);
  if (existing) {
    existing.rsvpStatus = rsvpStatus;
    existing.respondedAt = now;
  } else {
    list.push({ userId, rsvpStatus, respondedAt: now });
  }
  attendeesStore.set(meetingId, list);

  return res.json({ data: attachAttendees(meeting) });
});

router.delete('/:meetingId', requireAuth, (req, res) => {
  const meetingId = String(req.params.meetingId || '').trim();
  const idx = meetingsStore.findIndex((m) => m.id === meetingId);
  if (idx === -1) {
    return res.status(404).json({ error: 'Meeting not found.' });
  }

  const [removed] = meetingsStore.splice(idx, 1);
  attendeesStore.delete(meetingId);
  return res.json({ data: removed });
});

export default router;
