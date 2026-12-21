import { Router } from 'express';
import { requireAuth } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const filesStore = [];

function detectPreviewKind(mimeType, fileName) {
  const mime = String(mimeType || '').toLowerCase();
  const name = String(fileName || '').toLowerCase();

  if (mime.startsWith('image/')) return 'image';
  if (mime === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    /\.(md|txt|csv|log|yml|yaml|sql)$/.test(name)
  ) {
    return 'text';
  }
  if (/\.(js|jsx|ts|tsx|py|cpp|c|h|java|json|html|css)$/.test(name)) {
    return 'code';
  }
  return 'binary';
}

router.get('/', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const projectId = String(req.params?.projectId || req.query?.projectId || '').trim();
  const channelId = String(req.query?.channelId || '').trim();
  const kind = String(req.query?.previewKind || '').trim().toLowerCase();

  const data = filesStore.filter((f) => {
    if (workspaceId && String(f.workspaceId || '') !== workspaceId) return false;
    if (projectId && String(f.projectId || '') !== projectId) return false;
    if (channelId && String(f.channelId || '') !== channelId) return false;
    if (kind && String(f.previewKind || '').toLowerCase() !== kind) return false;
    return true;
  });

  return res.json({ data });
});

router.post('/', requireAuth, (req, res) => {
  const uploaderId = String(req.user?.id || 'anonymous').trim();
  const fileName = String(req.body?.fileName || req.body?.name || '').trim();
  const mimeType = String(req.body?.mimeType || req.body?.mime_type || 'application/octet-stream').trim();
  const storageUrl = String(req.body?.storageUrl || req.body?.url || '').trim();
  const sizeBytes = Math.max(0, Number.parseInt(String(req.body?.sizeBytes ?? req.body?.size ?? '0'), 10) || 0);
  const workspaceId = String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim();
  const projectId = req.params?.projectId ?? req.body?.projectId ?? null;
  const channelId = req.body?.channelId ? String(req.body.channelId).trim() : null;
  const previewText =
    req.body?.previewText !== undefined ? String(req.body.previewText).slice(0, 4000) : null;

  if (!fileName || !storageUrl) {
    return res.status(400).json({ error: 'fileName and storageUrl are required.' });
  }

  const previewKind = detectPreviewKind(mimeType, fileName);
  const record = {
    id: `file_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    workspaceId,
    projectId,
    channelId,
    uploadedBy: uploaderId,
    fileName,
    mimeType,
    sizeBytes,
    storageUrl,
    previewKind,
    previewText,
    downloadCount: 0,
    createdAt: new Date().toISOString(),
  };

  filesStore.push(record);
  return res.status(201).json({ data: record });
});

router.get('/:fileId/preview', requireAuth, (req, res) => {
  const fileId = String(req.params.fileId || '').trim();
  const file = filesStore.find((f) => f.id === fileId);
  if (!file) {
    return res.status(404).json({ error: 'File not found.' });
  }

  return res.json({
    data: {
      id: file.id,
      fileName: file.fileName,
      mimeType: file.mimeType,
      previewKind: file.previewKind,
      storageUrl: file.storageUrl,
      previewText: file.previewText,
      sizeBytes: file.sizeBytes,
    },
  });
});

router.post('/:fileId/download', requireAuth, (req, res) => {
  const fileId = String(req.params.fileId || '').trim();
  const file = filesStore.find((f) => f.id === fileId);
  if (!file) {
    return res.status(404).json({ error: 'File not found.' });
  }

  file.downloadCount += 1;
  return res.json({
    data: {
      id: file.id,
      storageUrl: file.storageUrl,
      downloadCount: file.downloadCount,
    },
  });
});

router.delete('/:fileId', requireAuth, (req, res) => {
  const fileId = String(req.params.fileId || '').trim();
  const idx = filesStore.findIndex((f) => f.id === fileId);
  if (idx === -1) {
    return res.status(404).json({ error: 'File not found.' });
  }

  const file = filesStore[idx];
  const userId = String(req.user?.id || '');
  const isOwner = String(file.uploadedBy) === userId;
  const isAdmin = String(req.user?.role || '').toLowerCase() === 'admin';
  if (!isOwner && !isAdmin) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const [removed] = filesStore.splice(idx, 1);
  return res.json({ data: removed });
});

export default router;
