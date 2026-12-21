import React, { useEffect, useMemo, useState } from 'react';

export default function CollaborativeDocEditor({
  documents = [],
  revisions = [],
  activeDocId = null,
  onSelectDoc,
  onCreateDoc,
  onSaveDoc,
  onUpdatePresence,
}) {
  const [newTitle, setNewTitle] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [summary, setSummary] = useState('');
  const [saving, setSaving] = useState(false);

  const selectedDoc = useMemo(() => {
    if (activeDocId) {
      return documents.find((d) => String(d.id ?? d._id) === String(activeDocId)) || null;
    }
    return documents[0] || null;
  }, [activeDocId, documents]);

  const selectedDocId = selectedDoc ? selectedDoc.id ?? selectedDoc._id : null;

  useEffect(() => {
    if (!selectedDoc) {
      setTitle('');
      setContent('');
      return;
    }
    setTitle(selectedDoc.title || '');
    setContent(selectedDoc.contentText ?? selectedDoc.content ?? '');
  }, [selectedDoc]);

  const docRevisions = useMemo(() => {
    if (!selectedDocId) return revisions;
    return revisions.filter(
      (r) => String(r.documentId ?? r.document_id ?? '') === String(selectedDocId)
    );
  }, [revisions, selectedDocId]);

  const handleCreateDoc = async (e) => {
    e.preventDefault();
    const cleanTitle = newTitle.trim();
    if (!cleanTitle || !onCreateDoc) return;
    await onCreateDoc({ title: cleanTitle, contentText: '' });
    setNewTitle('');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!selectedDocId || !onSaveDoc) return;
    setSaving(true);
    try {
      await onSaveDoc(selectedDocId, {
        title: title.trim() || selectedDoc?.title || 'Untitled',
        contentText: content,
        baseRevision: Number(selectedDoc?.revision ?? 1),
        summary: summary.trim() || 'Updated document content.',
      });
      setSummary('');
    } finally {
      setSaving(false);
    }
  };

  const handleCursorChange = (e) => {
    const cursorOffset = e.target.selectionStart ?? 0;
    const selectionEnd = e.target.selectionEnd ?? cursorOffset;
    const selectionLength = Math.max(0, selectionEnd - cursorOffset);
    if (selectedDocId && onUpdatePresence) {
      onUpdatePresence(selectedDocId, { cursorOffset, selectionLength });
    }
  };

  return (
    <div className="rtc-doc-editor">
      <aside className="rtc-doc-sidebar">
        <div className="rtc-sidebar-head">
          <strong>Documents</strong>
        </div>

        <ul className="rtc-doc-list">
          {documents.map((doc) => {
            const id = doc.id ?? doc._id;
            const isActive = String(id) === String(selectedDocId);
            return (
              <li key={id}>
                <button
                  type="button"
                  className={isActive ? 'active' : ''}
                  onClick={() => onSelectDoc && onSelectDoc(id)}
                >
                  <span>{doc.title}</span>
                  <span>v{doc.revision ?? 1}</span>
                </button>
              </li>
            );
          })}
        </ul>

        {onCreateDoc && (
          <form className="rtc-doc-create-form" onSubmit={handleCreateDoc}>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="New document title"
            />
            <button type="submit">Create</button>
          </form>
        )}
      </aside>

      <section className="rtc-doc-main">
        {selectedDoc ? (
          <form className="rtc-doc-form" onSubmit={handleSave}>
            <div className="rtc-doc-header">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Document title"
              />
              <span className="rtc-doc-rev">Revision {selectedDoc.revision ?? 1}</span>
            </div>

            {Array.isArray(selectedDoc.activeEditors) && selectedDoc.activeEditors.length > 0 && (
              <div className="rtc-doc-presence">
                Active editors:{' '}
                {selectedDoc.activeEditors.map((ed) => ed.userId).join(', ')}
              </div>
            )}

            <textarea
              rows={10}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              onSelect={handleCursorChange}
              onKeyUp={handleCursorChange}
              onClick={handleCursorChange}
              placeholder="Write collaborative notes..."
            />

            <div className="rtc-doc-footer">
              <input
                type="text"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Change summary (optional)"
              />
              <button type="submit" disabled={saving}>
                Save Revision
              </button>
            </div>
          </form>
        ) : (
          <div className="rtc-doc-empty">Select or create a document.</div>
        )}

        {docRevisions.length > 0 && (
          <div className="rtc-doc-revisions">
            <strong>Revisions</strong>
            <ul>
              {docRevisions.map((rev) => (
                <li key={rev.id ?? rev._id}>
                  <strong>v{rev.revision}</strong> by {rev.editorId ?? rev.editor_id ?? 'member'}
                  {rev.summary ? ` — ${rev.summary}` : ''}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
