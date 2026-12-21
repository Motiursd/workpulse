import React, { useCallback, useEffect, useMemo, useState } from 'react';
import TeamChatPanel from './TeamChatPanel.jsx';
import DirectMessagePanel from './DirectMessagePanel.jsx';
import GroupConversationPanel from './GroupConversationPanel.jsx';
import MentionInboxPanel from './MentionInboxPanel.jsx';
import ActivityFeedPanel from './ActivityFeedPanel.jsx';
import CollaborativeDocEditor from './CollaborativeDocEditor.jsx';
import FileSharePanel from './FileSharePanel.jsx';
import MeetingSchedulerPanel from './MeetingSchedulerPanel.jsx';

const TABS = [
  { id: 'chat', label: 'Team Chat' },
  { id: 'dm', label: 'Direct Messages' },
  { id: 'groups', label: 'Groups' },
  { id: 'mentions', label: 'Mentions' },
  { id: 'activity', label: 'Activity' },
  { id: 'docs', label: 'Docs' },
  { id: 'files', label: 'Files' },
  { id: 'meetings', label: 'Meetings' },
];

export default function CollaborationSuite({
  apiBase = '/api/v1',
  token = '',
  currentUserId = 'me',
  workspaceId = 'default',
  projectId = null,
}) {
  const [activeTab, setActiveTab] = useState('chat');
  const [error, setError] = useState('');

  const [messages, setMessages] = useState([]);
  const [directMessages, setDirectMessages] = useState([]);
  const [activePeerId, setActivePeerId] = useState('');
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState('');
  const [mentions, setMentions] = useState([]);
  const [activities, setActivities] = useState([]);
  const [docs, setDocs] = useState([]);
  const [activeDocId, setActiveDocId] = useState('');
  const [files, setFiles] = useState([]);
  const [meetings, setMeetings] = useState([]);

  const headers = useMemo(() => {
    const h = { 'Content-Type': 'application/json' };
    if (token) h.Authorization = `Bearer ${token}`;
    return h;
  }, [token]);

  const querySuffix = useMemo(() => {
    const params = new URLSearchParams();
    if (workspaceId) params.set('workspaceId', workspaceId);
    if (projectId) params.set('projectId', projectId);
    const qs = params.toString();
    return qs ? `?${qs}` : '';
  }, [workspaceId, projectId]);

  const requestJson = useCallback(
    async (path, options = {}) => {
      const res = await fetch(`${apiBase}${path}`, {
        ...options,
        headers: { ...headers, ...(options.headers || {}) },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || `Request failed (${res.status})`);
      }
      return json;
    },
    [apiBase, headers]
  );

  const loadAll = useCallback(async () => {
    setError('');
    try {
      const [
        chatRes,
        convRes,
        mentionRes,
        activityRes,
        docsRes,
        filesRes,
        meetingsRes,
      ] = await Promise.all([
        requestJson(`/chat${querySuffix}`),
        requestJson(`/conversations${querySuffix}`),
        requestJson(`/mentions${querySuffix}`),
        requestJson(`/activity${querySuffix}`),
        requestJson(`/docs${querySuffix}`),
        requestJson(`/files${querySuffix}`),
        requestJson(`/meetings${querySuffix}`),
      ]);

      setMessages(Array.isArray(chatRes.data) ? chatRes.data : []);
      const convList = Array.isArray(convRes.data) ? convRes.data : [];
      setConversations(convList);
      if (!activeConversationId && convList[0]?.id) {
        setActiveConversationId(convList[0].id);
      }
      setMentions(Array.isArray(mentionRes.data) ? mentionRes.data : []);
      setActivities(Array.isArray(activityRes.data) ? activityRes.data : []);
      const docList = Array.isArray(docsRes.data) ? docsRes.data : [];
      setDocs(docList);
      if (!activeDocId && docList[0]?.id) {
        setActiveDocId(docList[0].id);
      }
      setFiles(Array.isArray(filesRes.data) ? filesRes.data : []);
      setMeetings(Array.isArray(meetingsRes.data) ? meetingsRes.data : []);
    } catch (err) {
      setError(err.message || 'Failed to load collaboration data.');
    }
  }, [requestJson, querySuffix, activeConversationId, activeDocId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const loadDirectMessages = useCallback(
    async (peerId) => {
      if (!peerId) return;
      const res = await requestJson(
        `/direct-messages/${encodeURIComponent(peerId)}${querySuffix}`
      );
      setDirectMessages(Array.isArray(res.data) ? res.data : []);
    },
    [requestJson, querySuffix]
  );

  useEffect(() => {
    if (activePeerId) {
      loadDirectMessages(activePeerId).catch((err) => setError(err.message));
    }
  }, [activePeerId, loadDirectMessages]);

  useEffect(() => {
    if (typeof EventSource === 'undefined') return undefined;
    const streamUrl = `${apiBase}/activity/stream${querySuffix}`;
    const source = new EventSource(streamUrl);
    source.addEventListener('activity', (event) => {
      try {
        const parsed = JSON.parse(event.data);
        setActivities((prev) => [parsed, ...prev]);
      } catch {
        // Ignore malformed SSE frame
      }
    });
    return () => source.close();
  }, [apiBase, querySuffix]);

  const handleSendMessage = async (payload) => {
    const res = await requestJson('/chat', {
      method: 'POST',
      body: JSON.stringify({ ...payload, workspaceId, projectId }),
    });
    if (res.data) setMessages((prev) => [...prev, res.data]);
  };

  const handleDeleteMessage = async (id) => {
    await requestJson(`/chat/${encodeURIComponent(id)}`, { method: 'DELETE' });
    setMessages((prev) => prev.filter((m) => (m.id ?? m._id) !== id));
  };

  const handleSendDirectMessage = async (recipientId, body) => {
    setActivePeerId(recipientId);
    const res = await requestJson('/direct-messages', {
      method: 'POST',
      body: JSON.stringify({ recipientId, body, workspaceId }),
    });
    if (res.data) setDirectMessages((prev) => [...prev, res.data]);
  };

  const handleCreateConversation = async (payload) => {
    const res = await requestJson('/conversations', {
      method: 'POST',
      body: JSON.stringify({ ...payload, workspaceId }),
    });
    if (res.data) {
      setConversations((prev) => [res.data, ...prev]);
      setActiveConversationId(res.data.id);
    }
  };

  const handleSendConversationMessage = async (conversationId, body) => {
    const res = await requestJson(
      `/conversations/${encodeURIComponent(conversationId)}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({ body }),
      }
    );
    if (res.data) {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? { ...c, messages: [...(c.messages || []), res.data] }
            : c
        )
      );
    }
  };

  const handleCreateMention = async (payload) => {
    const res = await requestJson('/mentions', {
      method: 'POST',
      body: JSON.stringify({ ...payload, workspaceId, projectId }),
    });
    if (res.data) setMentions((prev) => [res.data, ...prev]);
  };

  const handleMarkMentionRead = async (id) => {
    const res = await requestJson(`/mentions/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
    });
    setMentions((prev) =>
      prev.map((m) => (m.id === id ? { ...m, ...(res.data || { isRead: true }) } : m))
    );
  };

  const handlePublishActivity = async (payload) => {
    const res = await requestJson('/activity', {
      method: 'POST',
      body: JSON.stringify({ ...payload, workspaceId, projectId }),
    });
    if (res.data) {
      setActivities((prev) => [res.data, ...prev]);
    }
  };

  const handleCreateDoc = async (payload) => {
    const res = await requestJson('/docs', {
      method: 'POST',
      body: JSON.stringify({ ...payload, workspaceId, projectId }),
    });
    if (res.data) {
      setDocs((prev) => [res.data, ...prev]);
      setActiveDocId(res.data.id);
    }
  };

  const handleSaveDoc = async (docId, payload) => {
    const res = await requestJson(`/docs/${encodeURIComponent(docId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (res.data) {
      setDocs((prev) => prev.map((d) => (d.id === docId ? res.data : d)));
    }
  };

  const handlePresenceHeartbeat = async (docId) => {
    await requestJson(`/docs/${encodeURIComponent(docId)}/presence`, {
      method: 'POST',
      body: JSON.stringify({ cursorOffset: 0 }),
    });
  };

  const handleShareFile = async (payload) => {
    const res = await requestJson('/files', {
      method: 'POST',
      body: JSON.stringify({ ...payload, workspaceId, projectId }),
    });
    if (res.data) setFiles((prev) => [res.data, ...prev]);
  };

  const handleDownloadFile = async (fileId) => {
    const res = await requestJson(`/files/${encodeURIComponent(fileId)}/download`, {
      method: 'POST',
    });
    if (res.data) {
      setFiles((prev) =>
        prev.map((f) =>
          f.id === fileId ? { ...f, downloadCount: res.data.downloadCount } : f
        )
      );
      if (res.data.storageUrl) {
        window.open(res.data.storageUrl, '_blank', 'noopener,noreferrer');
      }
    }
  };

  const handleDeleteFile = async (fileId) => {
    await requestJson(`/files/${encodeURIComponent(fileId)}`, { method: 'DELETE' });
    setFiles((prev) => prev.filter((f) => f.id !== fileId));
  };

  const handleScheduleMeeting = async (payload) => {
    const res = await requestJson('/meetings', {
      method: 'POST',
      body: JSON.stringify({ ...payload, workspaceId, projectId }),
    });
    if (res.data) setMeetings((prev) => [...prev, res.data]);
  };

  const handleUpdateMeeting = async (meetingId, payload) => {
    const res = await requestJson(`/meetings/${encodeURIComponent(meetingId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (res.data) {
      setMeetings((prev) => prev.map((m) => (m.id === meetingId ? res.data : m)));
    }
  };

  const handleRsvpMeeting = async (meetingId, rsvpStatus) => {
    const res = await requestJson(`/meetings/${encodeURIComponent(meetingId)}/rsvp`, {
      method: 'POST',
      body: JSON.stringify({ userId: currentUserId, rsvpStatus }),
    });
    if (res.data) {
      setMeetings((prev) => prev.map((m) => (m.id === meetingId ? res.data : m)));
    }
  };

  const handleDeleteMeeting = async (meetingId) => {
    await requestJson(`/meetings/${encodeURIComponent(meetingId)}`, { method: 'DELETE' });
    setMeetings((prev) => prev.filter((m) => m.id !== meetingId));
  };

  return (
    <section className="rtc-suite">
      <div className="rtc-suite-tabs" role="tablist">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={activeTab === tab.id ? 'is-active' : ''}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
        <button type="button" onClick={loadAll}>
          Refresh
        </button>
      </div>

      {error && <div className="rtc-suite-error">{error}</div>}

      <div className="rtc-suite-body">
        {activeTab === 'chat' && (
          <TeamChatPanel
            messages={messages}
            currentUserId={currentUserId}
            onSendMessage={handleSendMessage}
            onDeleteMessage={handleDeleteMessage}
          />
        )}
        {activeTab === 'dm' && (
          <DirectMessagePanel
            currentUserId={currentUserId}
            peerId={activePeerId}
            onSelectPeer={setActivePeerId}
            messages={directMessages}
            onSendDirectMessage={handleSendDirectMessage}
          />
        )}
        {activeTab === 'groups' && (
          <GroupConversationPanel
            conversations={conversations}
            activeConversationId={activeConversationId}
            onSelectConversation={setActiveConversationId}
            onCreateConversation={handleCreateConversation}
            onSendMessage={handleSendConversationMessage}
          />
        )}
        {activeTab === 'mentions' && (
          <MentionInboxPanel
            mentions={mentions}
            onCreateMention={handleCreateMention}
            onMarkRead={handleMarkMentionRead}
          />
        )}
        {activeTab === 'activity' && (
          <ActivityFeedPanel
            activities={activities}
            onPublishActivity={handlePublishActivity}
          />
        )}
        {activeTab === 'docs' && (
          <CollaborativeDocEditor
            docs={docs}
            activeDocId={activeDocId}
            onSelectDoc={setActiveDocId}
            onCreateDoc={handleCreateDoc}
            onSaveDoc={handleSaveDoc}
            onPresenceHeartbeat={handlePresenceHeartbeat}
          />
        )}
        {activeTab === 'files' && (
          <FileSharePanel
            files={files}
            onShareFile={handleShareFile}
            onDownloadFile={handleDownloadFile}
            onDeleteFile={handleDeleteFile}
          />
        )}
        {activeTab === 'meetings' && (
          <MeetingSchedulerPanel
            meetings={meetings}
            onScheduleMeeting={handleScheduleMeeting}
            onUpdateMeeting={handleUpdateMeeting}
            onRsvpMeeting={handleRsvpMeeting}
            onDeleteMeeting={handleDeleteMeeting}
          />
        )}
      </div>
    </section>
  );
}
