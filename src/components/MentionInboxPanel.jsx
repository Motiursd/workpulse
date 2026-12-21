import React, { useMemo, useState } from 'react';

export default function MentionInboxPanel({
  mentions = [],
  onMarkRead,
  onMarkAllRead,
}) {
  const [unreadOnly, setUnreadOnly] = useState(false);

  const visibleMentions = useMemo(() => {
    if (!unreadOnly) return mentions;
    return mentions.filter((m) => !(m.isRead ?? m.is_read));
  }, [mentions, unreadOnly]);

  const unreadCount = useMemo(
    () => mentions.filter((m) => !(m.isRead ?? m.is_read)).length,
    [mentions]
  );

  return (
    <div className="rtc-mentions-panel">
      <div className="rtc-mentions-toolbar">
        <div className="rtc-mentions-summary">
          <strong>Mentions</strong>
          <span className="rtc-unread-badge">{unreadCount}</span>
        </div>

        <div className="rtc-mentions-actions">
          <label className="rtc-filter-toggle">
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={(e) => setUnreadOnly(e.target.checked)}
            />
            Unread only
          </label>

          {onMarkAllRead && unreadCount > 0 && (
            <button type="button" onClick={() => onMarkAllRead()}>
              Mark all read
            </button>
          )}
        </div>
      </div>

      <div className="rtc-mentions-list">
        {visibleMentions.map((item) => {
          const id = item.id ?? item._id;
          const isRead = Boolean(item.isRead ?? item.is_read);
          return (
            <div key={id} className={`rtc-mention-item ${isRead ? 'read' : 'unread'}`}>
              <div className="rtc-mention-head">
                <strong>@{item.mentionedHandle || item.mentioned_handle || 'user'}</strong>
                <span>by {item.actorId || item.actor_id || 'member'}</span>
                {item.sourceType && <span>{item.sourceType}</span>}
              </div>

              {item.contextLabel && (
                <div className="rtc-mention-context">{item.contextLabel}</div>
              )}

              {item.excerpt && <div className="rtc-mention-excerpt">{item.excerpt}</div>}

              {!isRead && onMarkRead && (
                <button type="button" onClick={() => onMarkRead(id)}>
                  Mark read
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
