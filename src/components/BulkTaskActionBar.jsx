import React, { useState } from "react";

const STATUS_OPTIONS = ["Todo", "In Progress", "Completed"];
const PRIORITY_OPTIONS = ["Low", "Medium", "High"];

export default function BulkTaskActionBar({
  selectedCount = 0,
  onClearSelection,
  onBulkStatusChange,
  onBulkPriorityChange,
  onBulkDelete,
  busy = false,
}) {
  const [status, setStatus] = useState("In Progress");
  const [priority, setPriority] = useState("High");

  if (!selectedCount) return null;

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        padding: "10px 14px",
        marginBottom: 14,
        borderRadius: 10,
        border: "1px solid #bfdbfe",
        backgroundColor: "#eff6ff",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <strong style={{ fontSize: 13, color: "#1e3a8a" }}>
          {selectedCount} task{selectedCount > 1 ? "s" : ""} selected
        </strong>
        <button
          type="button"
          className="btn-secondary"
          disabled={busy}
          onClick={onClearSelection}
          style={{ padding: "4px 10px", fontSize: 12 }}
        >
          Clear
        </button>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <select
          value={status}
          disabled={busy}
          onChange={(e) => setStatus(e.target.value)}
          style={{
            padding: "6px 10px",
            borderRadius: 8,
            border: "1px solid #cbd5e1",
            backgroundColor: "#ffffff",
            fontSize: 12,
          }}
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn-secondary"
          disabled={busy}
          onClick={() => onBulkStatusChange?.(status)}
          style={{ padding: "6px 10px", fontSize: 12 }}
        >
          Set Status
        </button>

        <select
          value={priority}
          disabled={busy}
          onChange={(e) => setPriority(e.target.value)}
          style={{
            padding: "6px 10px",
            borderRadius: 8,
            border: "1px solid #cbd5e1",
            backgroundColor: "#ffffff",
            fontSize: 12,
          }}
        >
          {PRIORITY_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn-secondary"
          disabled={busy}
          onClick={() => onBulkPriorityChange?.(priority)}
          style={{ padding: "6px 10px", fontSize: 12 }}
        >
          Set Priority
        </button>

        <button
          type="button"
          className="btn-secondary"
          disabled={busy}
          onClick={onBulkDelete}
          style={{
            padding: "6px 10px",
            fontSize: 12,
            color: "#dc2626",
            borderColor: "#fecaca",
            backgroundColor: "#ffffff",
          }}
        >
          Delete Selected
        </button>
      </div>
    </div>
  );
}
