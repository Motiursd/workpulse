import React, { useMemo, useState } from 'react';

function renderBodyWithMentions(body) {
  const parts = String(body || '').split(/(@[a-zA-Z0-9._-]+)/g);
  return parts.map((part, idx) => {
    if (/^@[a-zA-Z0-9._-]+$/.test(part)) {
      return (
        <span key={idx} className="chat-mention">
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export default function TeamChatPanel({
  channels = [],
  messages = [],
  activeChannelId = null,
  currentUserId = '',
  onSelectChannel,
  onCreateChannel,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
}) {
  const [draft, setDraft] = useState('');
  const [newChannelName, setNewChannelName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingText, setEditingText] = useState('');
  const [sending, setSending] = useState(false);

  const selectedChannelId = useMemo(() => {
    if (activeChannelId) return activeChannelId;
    const first = channels[0];
    return first ? first.id ?? first._id : null;
  }, [activeChannelId, channels]);

  const visibleMessages = useMemo(() => {
    if (!selectedChannelId) return messages;
    return messages.filter(
      (m) => String(m.channelId ?? m.channel_id ?? '') === String(selectedChannelId)
    );
  }, [messages, selectedChannelId]);

  const handleSend = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !onSendMessage) return;
    setSending(true);
    try {
      await onSendMessage(selectedChannelId, { body: text });
      setDraft('');
    } finally {
      setSending(false);
    }
  };

  const handleCreateChannel = async (e) => {
    e.preventDefault();
    const name = newChannelName.trim();
    if (!name || !onCreateChannel) return;
    await onCreateChannel({ name, channelType: 'team' });
    setNewChannelName('');
  };

  const startEdit = (msg) => {
    setEditingId(msg.id ?? msg._id);
    setEditingText(msg.body || '');
  };

  const saveEdit = async (id) => {
    const text = editingText.trim();
    if (!text || !onEditMessage) return;
    await onEditMessage(id, { body: text });
    setEditingId(null);
    setEditingText('');
  };

  return (
    <div className="rtc-chat-panel">
      <aside className="rtc-channel-sidebar">
        <div className="rtc-sidebar-head">
          <strong>Channels</strong>
        </div>

        <ul className="rtc-channel-list">
          {channels.map((ch) => {
            const id = ch.id ?? ch._id;
            const isActive = String(id) === String(selectedChannelId);
            return (
              <li key={id}>
                <button
                  type="button"
                  className={isActive ? 'active' : ''}
                  onClick={() => onSelectChannel && onSelectChannel(id)}
                >
                  # {ch.name}
                </button>
              </li>
            );
          })}
        </ul>

        {onCreateChannel && (
          <form className="rtc-channel-form" onSubmit={handleCreateChannel}>
            <input
              type="text"
              value={newChannelName}
              onChange={(e) => setNewChannelName(e.target.value)}
              placeholder="New channel"
            />
            <button type="submit">Add</button>
          </form>
        )}
      </aside>

      <section className="rtc-message-pane">
        <div className="rtc-message-list">
          {visibleMessages.map((msg) => {
            const id = msg.id ?? msg._id;
            const senderId = String(msg.senderId ?? msg.sender_id ?? '');
            const canModify = currentUserId && senderId === String(currentUserId);
            const isEditing = editingId === id;

            return (
              <div key={id} className="rtc-message-item">
                <div className="rtc-message-meta">
                  <strong>{senderId || 'member'}</strong>
                  {msg.editedAt && <span>(edited)</span>}
                </div>

                {isEditing ? (
                  <div className="rtc-message-edit">
                    <input
                      type="text"
                      value={editingText}
                      onChange={(e) => setEditingText(e.target.value)}
                    />
                    <button type="button" onClick={() => saveEdit(id)}>
                      Save
                    </button>
                    <button type="button" onClick={() => setEditingId(null)}>
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="rtc-message-body">
                    {renderBodyWithMentions(msg.body)}
                  </div>
                )}

                {!isEditing && (onEditMessage || onDeleteMessage) && canModify && (
                  <div className="rtc-message-actions">
                    {onEditMessage && (
                      <button type="button" onClick={() => startEdit(msg)}>
                        Edit
                      </button>
                    )}
                    {onDeleteMessage && (
                      <button type="button" onClick={() => onDeleteMessage(id)}>
                        Delete
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <form className="rtc-composer" onSubmit={handleSend}>
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Message channel (use @username to mention)"
          />
          <button type="submit" disabled={sending}>
            Send
          </button>
        </form>
      </section>
    </div>
  );
}
