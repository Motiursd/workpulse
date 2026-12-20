import React, { useMemo, useState } from "react";
import { useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";

const DEFAULT_TEAM = [
  { name: "Md. Motiur Rahman", role: "Admin", email: "motiur0883@gmail.com" },
  { name: "Abrar Shahriar", role: "Member", email: "abrar@workpulse.local" },
  { name: "Estiak Fahim", role: "Member", email: "estiak@workpulse.local" },
];

export default function TeamCollaborationPanel() {
  const { teamMembers, tasks, activityLogs, onlineUsers, isAdmin } = useApp();
  const { user } = useAuth();

  const [selectedTaskId, setSelectedTaskId] = useState("general");
  const [commentText, setCommentText] = useState("");
  const [commentsByThread, setCommentsByThread] = useState({
    general: [
      {
        id: "c-1",
        author: "Md. Motiur Rahman",
        role: "Admin",
        text: "Kanban board and dashboard analytics are ready for review.",
        createdAt: new Date().toISOString(),
      },
    ],
  });

  const members = useMemo(() => {
    const list = Array.isArray(teamMembers) && teamMembers.length > 0
      ? teamMembers
      : DEFAULT_TEAM;

    const onlineEmails = new Set(
      (Array.isArray(onlineUsers) ? onlineUsers : []).map((u) =>
        String(u?.email || "").toLowerCase()
      )
    );

    return list.map((m, idx) => {
      const email = String(m?.email || "").toLowerCase();
      const isLead =
        String(m?.role || "").toLowerCase() === "admin" ||
        email === "motiur0883@gmail.com";
      return {
        id: m?.id ?? `member-${idx}`,
        name: m?.name || "Team Member",
        role: isLead ? "Admin" : m?.role || "Member",
        email: m?.email || "",
        online: email ? onlineEmails.has(email) : false,
      };
    });
  }, [teamMembers, onlineUsers]);

  const safeTasks = Array.isArray(tasks) ? tasks : [];
  const activeComments = commentsByThread[selectedTaskId] || [];

  const handleAddComment = (e) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed) return;

    const entry = {
      id: `c-${Date.now()}`,
      author: user?.name || user?.email || "Member",
      role: isAdmin ? "Admin" : "Member",
      text: trimmed,
      createdAt: new Date().toISOString(),
    };

    setCommentsByThread((prev) => ({
      ...prev,
      [selectedTaskId]: [entry, ...(prev[selectedTaskId] || [])],
    }));
    setCommentText("");
  };

  const timeline = useMemo(() => {
    const logs = Array.isArray(activityLogs) ? activityLogs : [];
    return logs.slice(0, 6);
  }, [activityLogs]);

  return (
    <div
      className="dashboard-card"
      style={{ marginTop: "20px", padding: "18px" }}
    >
      <div className="card-header panel-header" style={{ marginBottom: "14px" }}>
        <h3>Team Collaboration</h3>
        <span style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>
          {members.length} Active Members
        </span>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: "16px",
        }}
      >
        <div
          style={{
            border: "1px solid #e2e8f0",
            borderRadius: "10px",
            padding: "14px",
            backgroundColor: "#f8fafc",
          }}
        >
          <div style={{ fontSize: "13px", fontWeight: 700, marginBottom: "10px" }}>
            Team Members & Roles
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {members.map((m) => (
              <div
                key={m.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "8px 10px",
                  borderRadius: "8px",
                  backgroundColor: "#ffffff",
                  border: "1px solid #e2e8f0",
                }}
              >
                <div>
                  <div style={{ fontSize: "13px", fontWeight: 600, color: "#0f172a" }}>
                    {m.name}
                  </div>
                  <div style={{ fontSize: "11px", color: "#64748b" }}>
                    {m.online ? "Online now" : "Offline"}
                  </div>
                </div>
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    padding: "3px 8px",
                    borderRadius: "999px",
                    backgroundColor: m.role === "Admin" ? "#dbeafe" : "#f1f5f9",
                    color: m.role === "Admin" ? "#1d4ed8" : "#334155",
                  }}
                >
                  {m.role}
                </span>
              </div>
            ))}
          </div>

          <div style={{ fontSize: "13px", fontWeight: 700, margin: "16px 0 8px" }}>
            Activity Timeline
          </div>
          {timeline.length === 0 ? (
            <p style={{ fontSize: "12px", color: "#64748b", margin: 0 }}>
              No timeline events yet.
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {timeline.map((log, idx) => (
                <div
                  key={log?.id ?? idx}
                  style={{
                    paddingLeft: "10px",
                    borderLeft: "2px solid #2563eb",
                    fontSize: "12px",
                  }}
                >
                  <div style={{ color: "#0f172a", fontWeight: 500 }}>
                    {log?.message}
                  </div>
                  <div style={{ color: "#64748b", fontSize: "11px" }}>
                    {log?.timestamp
                      ? new Date(log.timestamp).toLocaleTimeString()
                      : "Just now"}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div
          style={{
            border: "1px solid #e2e8f0",
            borderRadius: "10px",
            padding: "14px",
            backgroundColor: "#f8fafc",
            display: "flex",
            flexDirection: "column",
            gap: "10px",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "8px",
              flexWrap: "wrap",
            }}
          >
            <span style={{ fontSize: "13px", fontWeight: 700 }}>
              Discussion & Comments
            </span>
            <select
              value={selectedTaskId}
              onChange={(e) => setSelectedTaskId(e.target.value)}
              style={{
                padding: "5px 8px",
                borderRadius: "6px",
                border: "1px solid #cbd5e1",
                backgroundColor: "#ffffff",
                fontSize: "12px",
              }}
            >
              <option value="general">General Workspace</option>
              {safeTasks.map((t, idx) => (
                <option key={t?.id ?? idx} value={String(t?.id ?? idx)}>
                  {t?.title || "Untitled Task"}
                </option>
              ))}
            </select>
          </div>

          <form onSubmit={handleAddComment} style={{ display: "flex", gap: "8px" }}>
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Write a comment or update..."
              style={{
                flex: 1,
                padding: "8px 10px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                backgroundColor: "#ffffff",
                fontSize: "12px",
              }}
            />
            <button type="submit" className="btn-primary">
              Post
            </button>
          </form>

          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {activeComments.length === 0 ? (
              <p style={{ fontSize: "12px", color: "#64748b", margin: 0 }}>
                No comments in this thread yet.
              </p>
            ) : (
              activeComments.map((c) => (
                <div
                  key={c.id}
                  style={{
                    padding: "10px",
                    borderRadius: "8px",
                    backgroundColor: "#ffffff",
                    border: "1px solid #e2e8f0",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: "11px",
                      color: "#64748b",
                      marginBottom: "4px",
                    }}
                  >
                    <strong style={{ color: "#0f172a" }}>
                      {c.author} ({c.role})
                    </strong>
                    <span>{new Date(c.createdAt).toLocaleTimeString()}</span>
                  </div>
                  <div style={{ fontSize: "12px", color: "#334155" }}>{c.text}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
