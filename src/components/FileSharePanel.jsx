import React, { useMemo, useState } from 'react';

function formatSize(bytes) {
  const n = Number(bytes || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export default function FileSharePanel({
  files = [],
  onShareFile,
  onDownloadFile,
  onDeleteFile,
}) {
  const [fileName, setFileName] = useState('');
  const [mimeType, setMimeType] = useState('text/plain');
  const [storageUrl, setStorageUrl] = useState('');
  const [sizeBytes, setSizeBytes] = useState(0);
  const [previewText, setPreviewText] = useState('');
  const [kindFilter, setKindFilter] = useState('all');
  const [previewingId, setPreviewingId] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const visibleFiles = useMemo(() => {
    if (kindFilter === 'all') return files;
    return files.filter(
      (f) => String(f.previewKind ?? f.preview_kind ?? 'binary').toLowerCase() === kindFilter
    );
  }, [files, kindFilter]);

  const activeFile = useMemo(
    () => files.find((f) => String(f.id ?? f._id) === String(previewingId)) || null,
    [files, previewingId]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!fileName.trim() || !storageUrl.trim() || !onShareFile) return;
    setSubmitting(true);
    try {
      await onShareFile({
        fileName: fileName.trim(),
        mimeType: mimeType.trim() || 'application/octet-stream',
        storageUrl: storageUrl.trim(),
        sizeBytes: Number(sizeBytes) || 0,
        previewText: previewText.trim() || null,
      });
      setFileName('');
      setStorageUrl('');
      setSizeBytes(0);
      setPreviewText('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rtc-files-panel">
      <form className="rtc-file-form" onSubmit={handleSubmit}>
        <input
          type="text"
          value={fileName}
          onChange={(e) => setFileName(e.target.value)}
          placeholder="File name (e.g. spec.md)"
        />
        <input
          type="text"
          value={mimeType}
          onChange={(e) => setMimeType(e.target.value)}
          placeholder="MIME type"
        />
        <input
          type="text"
          value={storageUrl}
          onChange={(e) => setStorageUrl(e.target.value)}
          placeholder="File URL"
        />
        <input
          type="number"
          min="0"
          value={sizeBytes}
          onChange={(e) => setSizeBytes(e.target.value)}
          placeholder="Size (bytes)"
        />
        <input
          type="text"
          value={previewText}
          onChange={(e) => setPreviewText(e.target.value)}
          placeholder="Text/code preview (optional)"
        />
        <button type="submit" disabled={submitting}>
          Share File
        </button>
      </form>

      <div className="rtc-file-toolbar">
        <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value)}>
          <option value="all">all</option>
          <option value="image">image</option>
          <option value="pdf">pdf</option>
          <option value="text">text</option>
          <option value="code">code</option>
          <option value="binary">binary</option>
        </select>
      </div>

      <div className="rtc-file-grid">
        {visibleFiles.map((file) => {
          const id = file.id ?? file._id;
          const kind = file.previewKind ?? file.preview_kind ?? 'binary';
          return (
            <div key={id} className="rtc-file-card">
              <div className="rtc-file-head">
                <strong>{file.fileName ?? file.file_name}</strong>
                <span>{kind}</span>
              </div>
              <div className="rtc-file-meta">
                <span>{formatSize(file.sizeBytes ?? file.size_bytes)}</span>
                <span>Downloads: {file.downloadCount ?? file.download_count ?? 0}</span>
              </div>
              <div className="rtc-file-actions">
                <button type="button" onClick={() => setPreviewingId(id)}>
                  Preview
                </button>
                {onDownloadFile && (
                  <button type="button" onClick={() => onDownloadFile(id)}>
                    Download
                  </button>
                )}
                {onDeleteFile && (
                  <button type="button" onClick={() => onDeleteFile(id)}>
                    Delete
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {activeFile && (
        <div className="rtc-file-preview-box">
          <div className="rtc-preview-head">
            <strong>Preview: {activeFile.fileName ?? activeFile.file_name}</strong>
            <button type="button" onClick={() => setPreviewingId(null)}>
              Close
            </button>
          </div>
          {(activeFile.previewKind ?? activeFile.preview_kind) === 'image' && (
            <img
              src={activeFile.storageUrl ?? activeFile.storage_url}
              alt={activeFile.fileName ?? activeFile.file_name}
              className="rtc-preview-img"
            />
          )}
          {(activeFile.previewKind ?? activeFile.preview_kind) === 'pdf' && (
            <iframe
              title={activeFile.fileName ?? activeFile.file_name}
              src={activeFile.storageUrl ?? activeFile.storage_url}
              className="rtc-preview-frame"
            />
          )}
          {(activeFile.previewText ?? activeFile.preview_text) && (
            <pre className="rtc-preview-code">
              {activeFile.previewText ?? activeFile.preview_text}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
