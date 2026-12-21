import React, { useMemo, useState } from 'react';

export default function DirectMessagePanel({
  threads = [],
  messages = [],
  activeThreadId = null,
  currentUserId = '',
  onSelectThread,
  onStartThread,
  onSendMessage,
  onMarkThreadRead,
  onEditMessage,
  onDeleteMessage,
}) {
  const [recipientId, setRecipientId] = useState('');
  const [draft, setDraft] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingText, setEditingText] = useState('');
  const [sending, setSending] = useState(false);

  const selectedThread = useMemo(() => {
    if (activeThreadId) {
      return threads.find((t) => String(t.id ?? t._id) === String(activeThreadId)) || null;
    }
    return threads[0] || null;
  }, [activeThreadId, threads]);

  const selectedThreadId = selectedThread ? selectedThread.id ?? selectedThread._id : null;

  const visibleMessages = useMemo(() => {
    if (!selectedThreadId) return messages;
    return messages.filter(
      (m) => String(m.threadId ?? m.thread_id ?? '') === String(selectedThreadId)
    );
  }, [messages, selectedThreadId]);

  const handleStartThread = async (e) => {
    e.preventDefault();
    const target = recipientId.trim();
    if (!target || !onStartThread) return;
    await onStartThread({ recipientId: target });
    setRecipientId('');
  };

  const handleSend = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !onSendMessage) return;

    const targetRecipient = selectedThread?.peerId || recipientId.trim();
    if (!targetRecipient) return;

    setSending(true);
    try {
      await onSendMessage({
        threadId: selectedThreadId,
        recipientId: targetRecipient,
        body: text,
      });
      setDraft('');
    } finally {
      setSending(false);
    }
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
    <div className="rtc-dm-panel">
      <aside className="rtc-dm-sidebar">
        <div className="rtc-sidebar-head">
          <strong>Direct Messages</strong>
        </div>

        {onStartThread && (
          <form className="rtc-dm-start-form" onSubmit={handleStartThread}>
            <input
              type="text"
              value={recipientId}
              onChange={(e) => setRecipientId(e.target.value)}
              placeholder="User ID to message"
            />
            <button type="submit">Start</button>
          </form>
        )}

        <ul className="rtc-dm-thread-list">
          {threads.map((thread) => {
            const id = thread.id ?? thread._id;
            const isActive = String(id) === String(selectedThreadId);
            const peer = thread.peerId || thread.userBId || thread.userAId || 'member';
            const unread = Number(thread.unreadCount || 0);

            return (
              <li key={id}>
                <button
                  type="button"
                  className={isActive ? 'active' : ''}
                  onClick={() => onSelectThread && onSelectThread(id)}
                >
                  <span>{peer}</span>
                  {unread > 0 && <span className="rtc-unread-badge">{unread}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      <section className="rtc-dm-pane">
        <div className="rtc-dm-toolbar">
          <strong>{selectedThread?.peerId || 'Select a conversation'}</strong>
          {selectedThreadId && onMarkThreadRead && (
            <button type="button" onClick={() => onMarkThreadRead(selectedThreadId)}>
              Mark as read
            </button>
          )}
        </div>

        <div className="rtc-dm-messages">
          {visibleMessages.map((msg) => {
            const id = msg.id ?? msg._id;
            const senderId = String(msg.senderId ?? msg.sender_id ?? '');
            const isMine = currentUserId && senderId === String(currentUserId);
            const isEditing = editingId === id;

            return (
              <div key={id} className={`rtc-dm-item ${isMine ? 'mine' : ''}`}>
                <div className="rtc-dm-meta">
                  <strong>{senderId || 'member'}</strong>
                  {msg.editedAt && <span>(edited)</span>}
                  {isMine && msg.readAt && <span>Read</span>}
                </div>

                {isEditing ? (
                  <div className="rtc-dm-edit">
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
                  <div className="rtc-dm-body">{msg.body}</div>
                )}

                {!isEditing && isMine && (onEditMessage || onDeleteMessage) && (
                  <div className="rtc-dm-actions">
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
            placeholder="Write a private message..."
          />
          <button type="submit" disabled={sending}>
            Send
          </button>
        </form>
      </section>
    </div>
  );
}
