import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { ok, fail, text, validate } from '../management.js';
import { pool } from '../db.js';
import { requireAuth } from '../middleware/rbac.js';

const router = Router();

const fallbackMeetingsStore = new Map();
const ALLOWED_STATUSES = new Set(['scheduled', 'completed', 'cancelled']);
const ALLOWED_RSVP = new Set(['pending', 'accepted', 'declined', 'tentative']);

function hasDatabasePool() {
  return Boolean(
    pool &&
      typeof pool.connect === 'function' &&
      typeof pool.query === 'function'
  );
}

function getMeetingsMap(req) {
  if (req?.app?.locals?.calendarMeetings instanceof Map) {
    return req.app.locals.calendarMeetings;
  }
  return fallbackMeetingsStore;
}

function mapMeetingRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    workspaceId: row.workspace_id ?? row.workspaceId ?? null,
    projectId: row.project_id ?? row.projectId ?? null,
    organizerId: row.organizer_id ?? row.organizerId,
    title: row.title ?? '',
    agenda: row.agenda ?? '',
    meetingUrl: row.meeting_url ?? row.meetingUrl ?? '',
    startsAt: row.starts_at ?? row.startsAt,
    endsAt: row.ends_at ?? row.endsAt,
    timezone: row.timezone ?? 'UTC',
    status: row.status ?? 'scheduled',
    attendees: Array.isArray(row.attendees) ? row.attendees : [],
    createdAt: row.created_at ?? row.createdAt ?? null,
    updatedAt: row.updated_at ?? row.updatedAt ?? null,
  };
}

const createMeetingCheck = validate(
  {
    title: (v) => text(180)(v) && String(v).trim().length > 0,
    agenda: text(2000),
    meetingUrl: text(1000),
    timezone: text(64),
    workspaceId: text(64),
    projectId: text(64),
  },
  ['title']
);

function validateMeetingId(req, res, next) {
  const id = String(req.params?.id || '').trim();
  if (!id || id.length > 120) {
    return fail(res, 400, 'Invalid meeting id');
  }
  return next();
}

function parseMeetingRange(body = {}) {
  const startsAt = String(body.startsAt ?? body.starts_at ?? '').trim();
  const endsAt = String(body.endsAt ?? body.ends_at ?? '').trim();
  const startMs = Date.parse(startsAt);
  const endMs = Date.parse(endsAt);
  if (!startsAt || !endsAt || Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return { error: 'Valid startsAt and endsAt timestamps are required' };
  }
  if (endMs < startMs) {
    return { error: 'endsAt cannot be earlier than startsAt' };
  }
  return { startsAt: new Date(startMs).toISOString(), endsAt: new Date(endMs).toISOString() };
}

router.get('/', requireAuth, async (req, res) => {
  try {
    const projectId = String(req.query?.projectId || '').trim();
    const workspaceId = String(req.query?.workspaceId || '').trim();
    const fromMs = req.query?.from ? Date.parse(String(req.query.from)) : NaN;
    const toMs = req.query?.to ? Date.parse(String(req.query.to)) : NaN;

    if (!hasDatabasePool()) {
      const store = getMeetingsMap(req);
      let list = Array.from(store.values());
      if (projectId) list = list.filter((m) => String(m.projectId || '') === projectId);
      if (workspaceId) list = list.filter((m) => String(m.workspaceId || '') === workspaceId);
      if (!Number.isNaN(fromMs)) list = list.filter((m) => Date.parse(m.endsAt) >= fromMs);
      if (!Number.isNaN(toMs)) list = list.filter((m) => Date.parse(m.startsAt) <= toMs);
      list.sort((a, b) => String(a.startsAt).localeCompare(String(b.startsAt)));
      return ok(res, 'Calendar events fetched', list);
    }

    const conditions = [];
    const params = [];
    if (projectId) {
      params.push(projectId);
      conditions.push(`m.project_id = $${params.length}`);
    }
    if (workspaceId) {
      params.push(workspaceId);
      conditions.push(`m.workspace_id = $${params.length}`);
    }
    if (!Number.isNaN(fromMs)) {
      params.push(new Date(fromMs).toISOString());
      conditions.push(`m.ends_at >= $${params.length}`);
    }
    if (!Number.isNaN(toMs)) {
      params.push(new Date(toMs).toISOString());
      conditions.push(`m.starts_at <= $${params.length}`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const meetingsRes = await pool.query(
      `SELECT m.*
       FROM scheduled_meetings m
       ${whereClause}
       ORDER BY m.starts_at ASC`,
      params
    );

    const ids = meetingsRes.rows.map((r) => r.id);
    const attendeesByMeeting = new Map();
    if (ids.length) {
      const attRes = await pool.query(
        `SELECT meeting_id, user_id, rsvp_status, responded_at
         FROM meeting_attendees
         WHERE meeting_id = ANY($1::varchar[])`,
        [ids]
      );
      for (const row of attRes.rows) {
        const arr = attendeesByMeeting.get(row.meeting_id) || [];
        arr.push({
          userId: row.user_id,
          rsvpStatus: row.rsvp_status,
          respondedAt: row.responded_at,
        });
        attendeesByMeeting.set(row.meeting_id, arr);
      }
    }

    const data = meetingsRes.rows.map((row) =>
      mapMeetingRow({ ...row, attendees: attendeesByMeeting.get(row.id) || [] })
    );
    return ok(res, 'Calendar events fetched', data);
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to fetch calendar events');
  }
});

router.post('/', requireAuth, createMeetingCheck, async (req, res) => {
  try {
    const range = parseMeetingRange(req.body);
    if (range.error) return fail(res, 400, range.error);

    const organizerId = String(req.user?.id || '').trim();
    const id = randomUUID();
    const nowIso = new Date().toISOString();
    const workspaceId = req.body?.workspaceId ? String(req.body.workspaceId).trim() : null;
    const projectId = req.body?.projectId ? String(req.body.projectId).trim() : null;
    const title = String(req.body.title).trim();
    const agenda = String(req.body?.agenda || '').trim();
    const meetingUrl = String(req.body?.meetingUrl || req.body?.meeting_url || '').trim();
    const timezone = String(req.body?.timezone || 'UTC').trim() || 'UTC';
    const rawAttendees = Array.isArray(req.body?.attendeeIds) ? req.body.attendeeIds : [];
    const attendeeIds = [...new Set([organizerId, ...rawAttendees.map(String).filter(Boolean)])];

    if (!hasDatabasePool()) {
      const store = getMeetingsMap(req);
      const item = mapMeetingRow({
        id,
        workspaceId,
        projectId,
        organizerId,
        title,
        agenda,
        meetingUrl,
        startsAt: range.startsAt,
        endsAt: range.endsAt,
        timezone,
        status: 'scheduled',
        attendees: attendeeIds.map((userId) => ({
          userId,
          rsvpStatus: userId === organizerId ? 'accepted' : 'pending',
          respondedAt: userId === organizerId ? nowIso : null,
        })),
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      store.set(id, item);
      return ok(res, 'Event scheduled', item, 201);
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const inserted = await client.query(
        `INSERT INTO scheduled_meetings (
           id, workspace_id, project_id, organizer_id, title, agenda, meeting_url,
           starts_at, ends_at, timezone, status, created_at, updated_at
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'scheduled',$11,$12)
         RETURNING *`,
        [
          id,
          workspaceId,
          projectId,
          organizerId,
          title,
          agenda,
          meetingUrl,
          range.startsAt,
          range.endsAt,
          timezone,
          nowIso,
          nowIso,
        ]
      );

      for (const userId of attendeeIds) {
        const rsvp = userId === organizerId ? 'accepted' : 'pending';
        await client.query(
          `INSERT INTO meeting_attendees (meeting_id, user_id, rsvp_status, responded_at)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (meeting_id, user_id) DO NOTHING`,
          [id, userId, rsvp, userId === organizerId ? nowIso : null]
        );
      }

      await client.query('COMMIT');
      const item = mapMeetingRow({
        ...inserted.rows[0],
        attendees: attendeeIds.map((userId) => ({
          userId,
          rsvpStatus: userId === organizerId ? 'accepted' : 'pending',
          respondedAt: userId === organizerId ? nowIso : null,
        })),
      });
      return ok(res, 'Event scheduled', item, 201);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to schedule event');
  }
});

router.patch('/:id/rsvp', requireAuth, validateMeetingId, async (req, res) => {
  try {
    const id = String(req.params.id).trim();
    const userId = String(req.user?.id || '').trim();
    const rsvpStatus = String(req.body?.status || req.body?.rsvpStatus || '').trim().toLowerCase();
    if (!ALLOWED_RSVP.has(rsvpStatus)) {
      return fail(res, 400, 'Invalid RSVP status');
    }
    const nowIso = new Date().toISOString();

    if (!hasDatabasePool()) {
      const store = getMeetingsMap(req);
      const existing = store.get(id);
      if (!existing) return fail(res, 404, 'Event not found');
      const attendees = Array.isArray(existing.attendees) ? [...existing.attendees] : [];
      const idx = attendees.findIndex((a) => a.userId === userId);
      const entry = { userId, rsvpStatus, respondedAt: nowIso };
      if (idx >= 0) attendees[idx] = entry;
      else attendees.push(entry);
      const updated = { ...existing, attendees, updatedAt: nowIso };
      store.set(id, updated);
      return ok(res, 'RSVP updated', updated);
    }

    const meetingRes = await pool.query(`SELECT id FROM scheduled_meetings WHERE id = $1 LIMIT 1`, [id]);
    if (!meetingRes.rows.length) return fail(res, 404, 'Event not found');

    await pool.query(
      `INSERT INTO meeting_attendees (meeting_id, user_id, rsvp_status, responded_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (meeting_id, user_id)
       DO UPDATE SET rsvp_status = EXCLUDED.rsvp_status, responded_at = EXCLUDED.responded_at`,
      [id, userId, rsvpStatus, nowIso]
    );

    return ok(res, 'RSVP updated', { meetingId: id, userId, rsvpStatus, respondedAt: nowIso });
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to update RSVP');
  }
});

router.patch('/:id', requireAuth, validateMeetingId, async (req, res) => {
  try {
    const id = String(req.params.id).trim();
    const status = req.body?.status ? String(req.body.status).trim().toLowerCase() : null;
    if (status && !ALLOWED_STATUSES.has(status)) {
      return fail(res, 400, 'Invalid event status');
    }
    const nowIso = new Date().toISOString();

    if (!hasDatabasePool()) {
      const store = getMeetingsMap(req);
      const existing = store.get(id);
      if (!existing) return fail(res, 404, 'Event not found');
      const updated = {
        ...existing,
        title: req.body?.title !== undefined ? String(req.body.title).trim() : existing.title,
        agenda: req.body?.agenda !== undefined ? String(req.body.agenda).trim() : existing.agenda,
        status: status || existing.status,
        updatedAt: nowIso,
      };
      store.set(id, updated);
      return ok(res, 'Event updated', updated);
    }

    const existingRes = await pool.query(`SELECT * FROM scheduled_meetings WHERE id = $1 LIMIT 1`, [id]);
    const existing = existingRes.rows[0];
    if (!existing) return fail(res, 404, 'Event not found');

    const updatedRes = await pool.query(
      `UPDATE scheduled_meetings
       SET title = $2,
           agenda = $3,
           status = $4,
           updated_at = $5
       WHERE id = $1
       RETURNING *`,
      [
        id,
        req.body?.title !== undefined ? String(req.body.title).trim() : existing.title,
        req.body?.agenda !== undefined ? String(req.body.agenda).trim() : existing.agenda,
        status || existing.status,
        nowIso,
      ]
    );
    return ok(res, 'Event updated', mapMeetingRow(updatedRes.rows[0]));
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to update event');
  }
});

router.delete('/:id', requireAuth, validateMeetingId, async (req, res) => {
  try {
    const id = String(req.params.id).trim();
    if (!hasDatabasePool()) {
      const store = getMeetingsMap(req);
      if (!store.delete(id)) return fail(res, 404, 'Event not found');
      return ok(res, 'Event deleted', { id });
    }
    const deleted = await pool.query(`DELETE FROM scheduled_meetings WHERE id = $1 RETURNING id`, [id]);
    if (!deleted.rowCount) return fail(res, 404, 'Event not found');
    return ok(res, 'Event deleted', { id });
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to delete event');
  }
});

export default router;
