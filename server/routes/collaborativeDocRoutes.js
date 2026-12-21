import { Router } from 'express';
import { requireAuth } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const docsStore = [
  {
    id: 'doc_sprint_notes',
    workspaceId: 'default',
    projectId: null,
    title: 'Sprint Planning Notes',
    contentText: 'Align API contracts, verify schema migrations, and review UI states.',
    revision: 1,
    updatedBy: 'system',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

const revisionsStore = [
  {
    id: 'rev_init_1',
    documentId: 'doc_sprint_notes',
    revision: 1,
    editorId: 'system',
    summary: 'Initial document created.',
    contentSnapshot: 'Align API contracts, verify schema migrations, and review UI states.',
    createdAt: new Date().toISOString(),
  },
];

const presenceStore = new Map();

function getActivePresence(docId) {
  const map = presenceStore.get(docId);
  if (!map) return [];
  const cutoff = Date.now() - 120000;
  const list = [];
  for (const [userId, entry] of map.entries()) {
    if (Date.parse(entry.lastSeenAt) >= cutoff) {
      list.push({ userId, ...entry });
    }
  }
  return list;
}

router.get('/', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const projectId = String(req.params?.projectId || req.query?.projectId || '').trim();

  const data = docsStore
    .filter((d) => {
      if (workspaceId && String(d.workspaceId || '') !== workspaceId) return false;
      if (projectId && String(d.projectId || '') !== projectId) return false;
      return true;
    })
    .map((d) => ({
      ...d,
      activeEditors: getActivePresence(d.id),
    }));

  return res.json({ data });
});

router.post('/', requireAuth, (req, res) => {
  const userId = String(req.user?.id || 'anonymous').trim();
  const title = String(req.body?.title || '').trim();
  const contentText = String(req.body?.contentText ?? req.body?.content ?? '').trim();
  const workspaceId = String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim();
  const projectId = req.params?.projectId ?? req.body?.projectId ?? null;

  if (!title) {
    return res.status(400).json({ error: 'Document title is required.' });
  }

  const now = new Date().toISOString();
  const id = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const doc = {
    id,
    workspaceId,
    projectId,
    title,
    contentText,
    revision: 1,
    updatedBy: userId,
    createdAt: now,
    updatedAt: now,
  };

  docsStore.push(doc);
  revisionsStore.push({
    id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    documentId: id,
    revision: 1,
    editorId: userId,
    summary: 'Document created.',
    contentSnapshot: contentText,
    createdAt: now,
  });

  return res.status(201).json({ data: { ...doc, activeEditors: [] } });
});

router.get('/:docId', requireAuth, (req, res) => {
  const docId = String(req.params.docId || '').trim();
  const doc = docsStore.find((d) => d.id === docId);
  if (!doc) {
    return res.status(404).json({ error: 'Document not found.' });
  }

  return res.json({
    data: {
      ...doc,
      activeEditors: getActivePresence(docId),
    },
  });
});

router.put('/:docId', requireAuth, (req, res) => {
  const userId = String(req.user?.id || 'anonymous').trim();
  const docId = String(req.params.docId || '').trim();
  const doc = docsStore.find((d) => d.id === docId);
  if (!doc) {
    return res.status(404).json({ error: 'Document not found.' });
  }

  const baseRevision = Number.parseInt(
    String(req.body?.baseRevision ?? req.body?.revision ?? doc.revision),
    10
  );
  if (!Number.isNaN(baseRevision) && baseRevision !== doc.revision) {
    return res.status(409).json({
      error: 'Document revision conflict.',
      currentRevision: doc.revision,
      currentContent: doc.contentText,
    });
  }

  const nextContent =
    req.body?.contentText !== undefined
      ? String(req.body.contentText)
      : req.body?.content !== undefined
        ? String(req.body.content)
        : doc.contentText;

  const nextTitle =
    typeof req.body?.title === 'string' && req.body.title.trim()
      ? req.body.title.trim()
      : doc.title;

  const summary = String(req.body?.summary || 'Updated document content.').trim();
  const now = new Date().toISOString();

  doc.title = nextTitle;
  doc.contentText = nextContent;
  doc.revision += 1;
  doc.updatedBy = userId;
  doc.updatedAt = now;

  revisionsStore.push({
    id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    documentId: docId,
    revision: doc.revision,
    editorId: userId,
    summary,
    contentSnapshot: nextContent,
    createdAt: now,
  });

  return res.json({
    data: {
      ...doc,
      activeEditors: getActivePresence(docId),
    },
  });
});

router.get('/:docId/revisions', requireAuth, (req, res) => {
  const docId = String(req.params.docId || '').trim();
  const doc = docsStore.find((d) => d.id === docId);
  if (!doc) {
    return res.status(404).json({ error: 'Document not found.' });
  }

  const list = revisionsStore
    .filter((r) => r.documentId === docId)
    .slice()
    .reverse();

  return res.json({ data: list });
});

router.post('/:docId/presence', requireAuth, (req, res) => {
  const userId = String(req.user?.id || 'anonymous').trim();
  const docId = String(req.params.docId || '').trim();
  const doc = docsStore.find((d) => d.id === docId);
  if (!doc) {
    return res.status(404).json({ error: 'Document not found.' });
  }

  const cursorOffset = Math.max(0, Number.parseInt(String(req.body?.cursorOffset ?? '0'), 10) || 0);
  const selectionLength = Math.max(
    0,
    Number.parseInt(String(req.body?.selectionLength ?? '0'), 10) || 0
  );

  const map = presenceStore.get(docId) || new Map();
  map.set(userId, {
    cursorOffset,
    selectionLength,
    lastSeenAt: new Date().toISOString(),
  });
  presenceStore.set(docId, map);

  return res.json({ data: getActivePresence(docId) });
});

export default router;
