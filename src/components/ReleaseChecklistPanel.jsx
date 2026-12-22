import React, { useEffect, useMemo, useState } from "react";
import { useToast } from "../context/ToastContext";

const STORAGE_KEY = "workpulse_release_checklist_v1";

const DEFAULT_ITEMS = [
  { id: "build", label: "Frontend production build passes (npm run build)", required: true },
  { id: "api", label: "Auth, search, tasks, and activity endpoints verified", required: true },
  { id: "errors", label: "ErrorBoundary and global error tracker active", required: true },
  { id: "export", label: "CSV/JSON exports escape formula injection & UTF-8 BOM", required: true },
  { id: "a11y", label: "Keyboard shortcuts, Esc close, and modal focus tested", required: false },
  { id: "deps", label: "Dependabot / moderate vulnerabilities reviewed", required: false },
];

export default function ReleaseChecklistPanel({ branches = [] }) {
  const { showToast } = useToast() || {};
  const [checked, setChecked] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(checked));
    } catch {
      // ignore storage errors
    }
  }, [checked]);

  const completedCount = useMemo(
    () => DEFAULT_ITEMS.filter((item) => Boolean(checked[item.id])).length,
    [checked]
  );

  const toggleItem = (id) => {
    setChecked((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const copySummary = async () => {
    const lines = [
      "## WorkPulse Release Checklist",
      `Progress: ${completedCount}/${DEFAULT_ITEMS.length}`,
      ...DEFAULT_ITEMS.map(
        (item) => `- [${checked[item.id] ? "x" : " "}] ${item.label}`
      ),
    ];
    if (branches.length > 0) {
      lines.push("", "Branches:", ...branches.map((b) => `- \`${b}\``));
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      showToast?.("Release summary copied to clipboard.", "info");
    } catch {
      showToast?.("Could not copy summary.", "error");
    }
  };

  return (
    <div className="dashboard-card">
      <div
        className="card-header"
        style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}
      >
        <div>
          <h3 style={{ margin: 0 }}>Release Readiness Checklist</h3>
          <span style={{ fontSize: 12, color: "#64748b" }}>
            {completedCount} of {DEFAULT_ITEMS.length} checks completed
          </span>
        </div>
        <button type="button" className="btn-secondary" onClick={copySummary}>
          Copy PR Summary
        </button>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {DEFAULT_ITEMS.map((item) => (
          <label
            key={item.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "8px 12px",
              borderRadius: 8,
              border: "1px solid #e2e8f0",
              backgroundColor: checked[item.id] ? "#f0fdf4" : "#ffffff",
              fontSize: 13,
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              checked={Boolean(checked[item.id])}
              onChange={() => toggleItem(item.id)}
            />
            <span style={{ flex: 1 }}>{item.label}</span>
            {item.required && (
              <span style={{ fontSize: 11, color: "#0f766e", fontWeight: 600 }}>
                Required
              </span>
            )}
          </label>
        ))}
      </div>
    </div>
  );
}
