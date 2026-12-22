import React, { useCallback, useEffect, useMemo, useState } from "react";
import "../styles/dashboard.css";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

const ADMIN_EMAIL = "motiur0883@gmail.com";

function isAdminUser(user) {
  const role = String(user?.role || "").trim().toLowerCase();
  const email = String(user?.email || "").trim().toLowerCase();
  return role === "admin" || email === ADMIN_EMAIL;
}

function formatTimestamp(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString();
}

export default function AuditLogs() {
  const { user } = useAuth() || {};
  const { showToast } = useToast() || {};
  const isAdmin = isAdminUser(user);

  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("all");

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/audit-logs?limit=100", {
        credentials: "include",
      });
      if (!res.ok) {
        const msg =
          res.status === 403
            ? "Only admins can view audit logs."
            : `Failed to load audit logs (${res.status})`;
        setError(msg);
        setLogs([]);
        return;
      }
      const data = await res.json();
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.logs)
        ? data.logs
        : Array.isArray(data?.items)
        ? data.items
        : [];
      setLogs(list);
    } catch (err) {
      const msg = err?.message || "Network error while loading audit logs.";
      setError(msg);
      showToast?.(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const actions = useMemo(() => {
    const set = new Set();
    logs.forEach((item) => {
      if (item?.action) set.add(String(item.action));
    });
    return ["all", ...Array.from(set).sort()];
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((item) => {
      const matchesAction =
        actionFilter === "all" ||
        String(item?.action || "").toLowerCase() === actionFilter.toLowerCase();
      if (!matchesAction) return false;
      if (!q) return true;
      const haystack = [
        item?.action,
        item?.actor,
        item?.actorEmail,
        item?.target,
        item?.details,
        item?.ip,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [logs, search, actionFilter]);

  return (
    <div className="dashboard-container">
      <div className="dashboard-header">
        <div>
          <h1>Audit Logs</h1>
          <p className="dashboard-subtitle">
            {isAdmin
              ? "Security and workspace activity trail across authentication, tasks, and settings."
              : "Restricted view: audit history is primarily visible to workspace administrators."}
          </p>
        </div>
        <div className="dashboard-actions">
          <button type="button" className="btn-secondary" onClick={loadLogs}>
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      <div className="dashboard-card" style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search actor, action, target, IP..."
            style={{
              flex: "1 1 240px",
              padding: "9px 12px",
              borderRadius: 8,
              border: "1px solid #cbd5e1",
            }}
          />
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            style={{
              padding: "9px 12px",
              borderRadius: 8,
              border: "1px solid #cbd5e1",
              backgroundColor: "#ffffff",
            }}
          >
            {actions.map((act) => (
              <option key={act} value={act}>
                {act === "all" ? "All Actions" : act}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div
          className="dashboard-card"
          style={{
            marginBottom: 16,
            border: "1px solid #fecaca",
            backgroundColor: "#fef2f2",
            color: "#b91c1c",
          }}
        >
          {error}
        </div>
      )}

      <div className="dashboard-card">
        {loading ? (
          <p className="dashboard-subtitle">Loading audit logs...</p>
        ) : filteredLogs.length === 0 ? (
          <p className="dashboard-subtitle">No audit entries match your filter.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid #e2e8f0", textAlign: "left" }}>
                  <th style={{ padding: "10px 8px" }}>Time</th>
                  <th style={{ padding: "10px 8px" }}>Action</th>
                  <th style={{ padding: "10px 8px" }}>Actor</th>
                  <th style={{ padding: "10px 8px" }}>Target</th>
                  <th style={{ padding: "10px 8px" }}>Details</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.map((row, idx) => (
                  <tr
                    key={row?.id ?? idx}
                    style={{ borderBottom: "1px solid #f1f5f9" }}
                  >
                    <td style={{ padding: "10px 8px", whiteSpace: "nowrap", color: "#64748b" }}>
                      {formatTimestamp(row?.createdAt || row?.timestamp)}
                    </td>
                    <td style={{ padding: "10px 8px", fontWeight: 600, color: "#0f172a" }}>
                      {row?.action || "event"}
                    </td>
                    <td style={{ padding: "10px 8px" }}>
                      {row?.actor || row?.actorEmail || "system"}
                    </td>
                    <td style={{ padding: "10px 8px", color: "#475569" }}>
                      {row?.target || "—"}
                    </td>
                    <td style={{ padding: "10px 8px", color: "#475569" }}>
                      {typeof row?.details === "string"
                        ? row.details
                        : row?.details
                        ? JSON.stringify(row.details)
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
