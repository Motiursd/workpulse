import React, { useState } from 'react';

export default function MeetingSchedulerPanel({
  meetings = [],
  onScheduleMeeting,
  onUpdateMeeting,
  onRsvpMeeting,
  onDeleteMeeting,
}) {
  const [title, setTitle] = useState('');
  const [agenda, setAgenda] = useState('');
  const [meetingUrl, setMeetingUrl] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [attendeeInput, setAttendeeInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !startsAt || !endsAt || !onScheduleMeeting) return;
    setSubmitting(true);
    try {
      const attendeeIds = attendeeInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await onScheduleMeeting({
        title: title.trim(),
        agenda: agenda.trim(),
        meetingUrl: meetingUrl.trim(),
        startsAt: new Date(startsAt).toISOString(),
        endsAt: new Date(endsAt).toISOString(),
        attendeeIds,
      });
      setTitle('');
      setAgenda('');
      setMeetingUrl('');
      setStartsAt('');
      setEndsAt('');
      setAttendeeInput('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rtc-meetings-panel">
      <form className="rtc-meeting-form" onSubmit={handleSubmit}>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Meeting title"
        />
        <input
          type="text"
          value={agenda}
          onChange={(e) => setAgenda(e.target.value)}
          placeholder="Agenda"
        />
        <input
          type="text"
          value={meetingUrl}
          onChange={(e) => setMeetingUrl(e.target.value)}
          placeholder="Meeting link (optional)"
        />
        <input
          type="datetime-local"
          value={startsAt}
          onChange={(e) => setStartsAt(e.target.value)}
        />
        <input
          type="datetime-local"
          value={endsAt}
          onChange={(e) => setEndsAt(e.target.value)}
        />
        <input
          type="text"
          value={attendeeInput}
          onChange={(e) => setAttendeeInput(e.target.value)}
          placeholder="Attendee IDs (comma separated)"
        />
        <button type="submit" disabled={submitting}>
          Schedule Meeting
        </button>
      </form>

      <div className="rtc-meeting-list">
        {meetings.map((mtg) => {
          const id = mtg.id ?? mtg._id;
          const status = mtg.status || 'scheduled';
          const attendees = Array.isArray(mtg.attendees) ? mtg.attendees : [];

          return (
            <div key={id} className="rtc-meeting-card">
              <div className="rtc-meeting-head">
                <strong>{mtg.title}</strong>
                <span>{status}</span>
              </div>

              {mtg.agenda && <div className="rtc-meeting-agenda">{mtg.agenda}</div>}

              <div className="rtc-meeting-time">
                <span>{mtg.startsAt ?? mtg.starts_at}</span>
                <span> → </span>
                <span>{mtg.endsAt ?? mtg.ends_at}</span>
              </div>

              {(mtg.meetingUrl ?? mtg.meeting_url) && (
                <div className="rtc-meeting-link">
                  <a
                    href={mtg.meetingUrl ?? mtg.meeting_url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Join Link
                  </a>
                </div>
              )}

              {attendees.length > 0 && (
                <div className="rtc-meeting-attendees">
                  {attendees.map((att) => (
                    <span key={att.userId}>
                      {att.userId} ({att.rsvpStatus})
                    </span>
                  ))}
                </div>
              )}

              <div className="rtc-meeting-actions">
                {onRsvpMeeting && (
                  <>
                    <button type="button" onClick={() => onRsvpMeeting(id, 'accepted')}>
                      Accept
                    </button>
                    <button type="button" onClick={() => onRsvpMeeting(id, 'tentative')}>
                      Maybe
                    </button>
                    <button type="button" onClick={() => onRsvpMeeting(id, 'declined')}>
                      Decline
                    </button>
                  </>
                )}
                {onUpdateMeeting && status !== 'completed' && (
                  <button
                    type="button"
                    onClick={() => onUpdateMeeting(id, { status: 'completed' })}
                  >
                    Complete
                  </button>
                )}
                {onUpdateMeeting && status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={() => onUpdateMeeting(id, { status: 'cancelled' })}
                  >
                    Cancel
                  </button>
                )}
                {onDeleteMeeting && (
                  <button type="button" onClick={() => onDeleteMeeting(id)}>
                    Delete
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
