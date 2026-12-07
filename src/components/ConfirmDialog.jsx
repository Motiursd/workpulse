import React, { useEffect } from "react";

export default function ConfirmDialog({
  isOpen,
  title = "Are you sure?",
  message = "This action cannot be undone.",
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = true,
  loading = false,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && !loading) {
        onCancel?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, loading, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      onClick={loading ? undefined : onCancel}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9998,
        backgroundColor: "rgba(15, 23, 42, 0.55)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: "400px",
          padding: "20px",
          borderRadius: "12px",
          backgroundColor: "var(--bg-surface, #ffffff)",
          color: "var(--text-primary, #0f172a)",
          border: "1px solid var(--border-subtle, #e2e8f0)",
          boxShadow: "0 16px 36px rgba(0, 0, 0, 0.25)",
        }}
      >
        <h3 style={{ margin: "0 0 8px", fontSize: "17px" }}>{title}</h3>
        <p
          style={{
            margin: "0 0 20px",
            fontSize: "14px",
            color: "var(--text-muted, #475569)",
          }}
        >
          {message}
        </p>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            style={{
              padding: "8px 14px",
              borderRadius: "8px",
              border: "1px solid var(--border-subtle, #cbd5e1)",
              backgroundColor: "transparent",
              color: "inherit",
              fontWeight: 500,
              cursor: loading ? "not-allowed" : "pointer",
              opacity: loading ? 0.6 : 1,
            }}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            style={{
              padding: "8px 14px",
              borderRadius: "8px",
              border: "none",
              backgroundColor: danger ? "#dc2626" : "#2563eb",
              color: "#ffffff",
              fontWeight: 600,
              cursor: loading ? "not-allowed" : "pointer",
              opacity: loading ? 0.75 : 1,
            }}
          >
            {loading ? "Processing..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}