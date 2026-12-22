import React, { useEffect, useMemo, useState } from "react";

function getKind(file) {
  const mime = String(file?.type || file?.mimeType || "").toLowerCase();
  const name = String(file?.name || file?.filename || "").toLowerCase();

  if (mime.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg)$/i.test(name)) {
    return "image";
  }
  if (mime === "application/pdf" || name.endsWith(".pdf")) {
    return "pdf";
  }
  if (
    mime.startsWith("text/") ||
    mime.includes("json") ||
    /\.(txt|md|csv|json|js|jsx|ts|tsx|css|html|log)$/i.test(name)
  ) {
    return "text";
  }
  return "binary";
}

export default function FilePreviewModal({ file, onClose }) {
  const [textContent, setTextContent] = useState("");
  const [loadingText, setLoadingText] = useState(false);

  const kind = useMemo(() => (file ? getKind(file) : "binary"), [file]);
  const url = file?.url || file?.previewUrl || "";
  const title = file?.name || file?.filename || "File Preview";

  useEffect(() => {
    if (!file) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [file, onClose]);

  useEffect(() => {
    if (!file || kind !== "text") {
      setTextContent("");
      return;
    }
    if (typeof file.content === "string") {
      setTextContent(file.content.slice(0, 50000));
      return;
    }
    if (!url) return;

    let active = true;
    setLoadingText(true);
    fetch(url, { credentials: "include" })
      .then((res) => (res.ok ? res.text() : ""))
      .then((txt) => {
        if (active) setTextContent(txt.slice(0, 50000));
      })
      .catch(() => {
        if (active) setTextContent("Unable to load text preview.");
      })
      .finally(() => {
        if (active) setLoadingText(false);
      });

    return () => {
      active = false;
    };
  }, [file, kind, url]);

  if (!file) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(15, 23, 42, 0.65)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
        zIndex: 9999,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 820,
          maxHeight: "85vh",
          backgroundColor: "#ffffff",
          color: "#0f172a",
          borderRadius: 12,
          border: "1px solid #e2e8f0",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          boxShadow: "0 24px 60px rgba(15, 23, 42, 0.3)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            padding: "12px 16px",
            borderBottom: "1px solid #e2e8f0",
          }}
        >
          <strong style={{ fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {title}
          </strong>
          <div style={{ display: "inline-flex", gap: 8 }}>
            {url && (
              <a
                href={url}
                download={title}
                className="btn-secondary"
                style={{ textDecoration: "none", fontSize: 12 }}
              >
                Download
              </a>
            )}
            <button type="button" className="btn-secondary" onClick={onClose}>
              Close
            </button>
          </div>
        </div>

        <div style={{ flex: 1, overflow: "auto", padding: 16, backgroundColor: "#f8fafc" }}>
          {kind === "image" && url && (
            <img
              src={url}
              alt={title}
              style={{ maxWidth: "100%", maxHeight: "68vh", display: "block", margin: "0 auto", borderRadius: 8 }}
            />
          )}

          {kind === "pdf" && url && (
            <iframe
              src={url}
              title={title}
              style={{ width: "100%", height: "68vh", border: "none", borderRadius: 8, backgroundColor: "#fff" }}
            />
          )}

          {kind === "text" && (
            <pre
              style={{
                margin: 0,
                padding: 14,
                borderRadius: 8,
                backgroundColor: "#0f172a",
                color: "#e2e8f0",
                fontSize: 12,
                overflowX: "auto",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
              }}
            >
              {loadingText ? "Loading preview..." : textContent || "Empty file."}
            </pre>
          )}

          {kind === "binary" && (
            <div style={{ textAlign: "center", padding: "36px 16px", color: "#475569" }}>
              <p style={{ marginBottom: 12 }}>
                Inline preview is not available for this file type.
              </p>
              {url && (
                <a href={url} download={title} className="btn-primary" style={{ textDecoration: "none" }}>
                  Download File
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
