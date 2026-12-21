import React, { useMemo, useState } from 'react';

export default function GroupConversationPanel({
  groups = [],
  messages = [],
  activeGroupId = null,
  onSelectGroup,
  onCreateGroup,
  onAddMembers,
  onToggleMute,
  onSendMessage,
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [memberInput, setMemberInput] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const selectedGroup = useMemo(() => {
    if (activeGroupId) {
      return groups.find((g) => String(g.id ?? g._id) === String(activeGroupId)) || null;
    }
    return groups[0] || null;
  }, [activeGroupId, groups]);

  const selectedGroupId = selectedGroup ? selectedGroup.id ?? selectedGroup._id : null;

  const visibleMessages = useMemo(() => {
    if (!selectedGroupId) return messages;
    return messages.filter(
      (m) => String(m.groupId ?? m.group_id ?? '') === String(selectedGroupId)
    );
  }, [messages, selectedGroupId]);

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle || !onCreateGroup) return;
    const memberIds = memberInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    await onCreateGroup({
      title: cleanTitle,
      description: description.trim(),
      memberIds,
    });
    setTitle('');
    setDescription('');
    setMemberInput('');
  };

  const handleAddMembers = async (e) => {
    e.preventDefault();
    if (!selectedGroupId || !onAddMembers) return;
    const memberIds = memberInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (memberIds.length === 0) return;
    await onAddMembers(selectedGroupId, memberIds);
    setMemberInput('');
  };

  const handleSend = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !selectedGroupId || !onSendMessage) return;
    setSending(true);
    try {
      await onSendMessage(selectedGroupId, { body: text });
      setDraft('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="rtc-group-panel">
      <aside className="rtc-group-sidebar">
        <div className="rtc-sidebar-head">
          <strong>Groups</strong>
        </div>

        <ul className="rtc-group-list">
          {groups.map((grp) => {
            const id = grp.id ?? grp._id;
            const isActive = String(id) === String(selectedGroupId);
            return (
              <li key={id}>
                <button
                  type="button"
                  className={isActive ? 'active' : ''}
                  onClick={() => onSelectGroup && onSelectGroup(id)}
                >
                  <span>{grp.title || grp.name}</span>
                  {grp.muted && <span className="rtc-muted-tag">Muted</span>}
                </button>
              </li>
            );
          })}
        </ul>

        {onCreateGroup && (
          <form className="rtc-group-form" onSubmit={handleCreateGroup}>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Group title"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description"
            />
            <input
              type="text"
              value={memberInput}
              onChange={(e) => setMemberInput(e.target.value)}
              placeholder="Member IDs (comma separated)"
            />
            <button type="submit">Create Group</button>
          </form>
        )}
      </aside>

      <section className="rtc-group-pane">
        <div className="rtc-group-toolbar">
          <div>
            <strong>{selectedGroup?.title || 'Select a group'}</strong>
            {selectedGroup?.description && <p>{selectedGroup.description}</p>}
          </div>

          {selectedGroupId && (
            <div className="rtc-group-actions">
              {onAddMembers && (
                <form className="rtc-inline-members" onSubmit={handleAddMembers}>
                  <input
                    type="text"
                    value={memberInput}
                    onChange={(e) => setMemberInput(e.target.value)}
                    placeholder="Add user IDs"
                  />
                  <button type="submit">Invite</button>
                </form>
              )}
              {onToggleMute && (
                <button
                  type="button"
                  onClick={() => onToggleMute(selectedGroupId, !selectedGroup?.muted)}
                >
                  {selectedGroup?.muted ? 'Unmute' : 'Mute'}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="rtc-group-messages">
          {visibleMessages.map((msg) => {
            const id = msg.id ?? msg._id;
            return (
              <div key={id} className="rtc-group-msg">
                <strong>{msg.senderId ?? msg.sender_id ?? 'member'}</strong>
                <div>{msg.body}</div>
              </div>
            );
          })}
        </div>

        <form className="rtc-composer" onSubmit={handleSend}>
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Message group..."
          />
          <button type="submit" disabled={sending}>
            Send
          </button>
        </form>
      </section>
    </div>
  );
}
