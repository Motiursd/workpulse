import React, { useMemo } from "react";
import { useApp } from "../context/AppContext";

function isCompleted(task) {
  const s = String(task?.status || "").toLowerCase();
  return Boolean(task?.completed) || s === "completed" || s === "done" || s === "shipped";
}

function escapeCsv(value) {
  const str = String(value ?? "");
  return `"${str.replace(/"/g, '""')}"`;
}

export default function ReportsExport() {
  const { projects, tasks, teamMembers } = useApp();

  const safeProjects = Array.isArray(projects) ? projects : [];
  const safeTasks = Array.isArray(tasks) ? tasks : [];

  const memberProductivity = useMemo(() => {
    const baseNames =
      Array.isArray(teamMembers) && teamMembers.length > 0
        ? teamMembers.map((m) => m?.name).filter(Boolean)
        : ["Md. Motiur Rahman", "Abrar Shahriar", "Estiak Fahim"];

    const map = new Map();
    baseNames.forEach((name) => {
      map.set(name, { name, assigned: 0, completed: 0 });
    });

    safeTasks.forEach((t) => {
      const name = t?.assignee || "Unassigned";
      if (!map.has(name)) {
        map.set(name, { name, assigned: 0, completed: 0 });
      }
      const entry = map.get(name);
      entry.assigned += 1;
      if (isCompleted(t)) entry.completed += 1;
    });

    return Array.from(map.values()).map((row) => ({
      ...row,
      rate: row.assigned > 0 ? Math.round((row.completed / row.assigned) * 100) : 0,
    }));
  }, [teamMembers, safeTasks]);

  const handleExportCsv = () => {
    const headers = ["Task Title", "Project", "Assignee", "Priority", "Status", "Due Date"];
    const rows = safeTasks.map((t) => [
      escapeCsv(t?.title || "Untitled Task"),
      escapeCsv(t?.project || "General"),
      escapeCsv(t?.assignee || "Unassigned"),
      escapeCsv(t?.priority || "Medium"),
      escapeCsv(t?.status || "Todo"),
      escapeCsv(t?.dueDate || ""),
    ]);

    const csvContent = [headers.map(escapeCsv).join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `workpulse-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = () => {
    window.print();
  };

  const completedCount = safeTasks.filter(isCompleted).length;
  const completionRate =
    safeTasks.length > 0 ? Math.round((completedCount / safeTasks.length) * 100) : 0;

  return (
    <div
      className="dashboard-card"
      style={{ marginTop: "20px", padding: "18px" }}
    >
      <div
        className="card-header panel-header"
        style={{ marginBottom: "14px", flexWrap: "wrap", gap: "10px" }}
      >
        <div>
          <h3 style={{ margin: 0 }}>Analytics & Reports</h3>
          <p style={{ margin: "4px 0 0", fontSize: "12px", color: "#64748b" }}>
            Task Completion: {completedCount}/{safeTasks.length} ({completionRate}%) • Projects: {safeProjects.length}
          </p>
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button type="button" className="btn-secondary" onClick={handleExportCsv}>
            Export CSV
          </button>
          <button type="button" className="btn-primary" onClick={handleExportPdf}>
            Export PDF
          </button>
        </div>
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
            Project Performance
          </div>
          {safeProjects.length === 0 ? (
            <p style={{ fontSize: "12px", color: "#64748b", margin: 0 }}>
              No projects available.
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {safeProjects.map((p, idx) => {
                const pct = Math.max(0, Math.min(100, Number(p?.progress ?? 0) || 0));
                return (
                  <div key={p?.id ?? idx}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "12px",
                        fontWeight: 600,
                        marginBottom: "4px",
                      }}
                    >
                      <span>{p?.name || p?.title || "Untitled Project"}</span>
                      <span>{pct}%</span>
                    </div>
                    <div
                      style={{
                        height: "8px",
                        borderRadius: "999px",
                        backgroundColor: "#e2e8f0",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          height: "100%",
                          width: `${pct}%`,
                          backgroundColor: pct === 100 ? "#16a34a" : "#2563eb",
                          borderRadius: "999px",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div
          style={{
            border: "1px solid #e2e8f0",
            borderRadius: "10px",
            padding: "14px",
            backgroundColor: "#f8fafc",
          }}
        >
          <div style={{ fontSize: "13px", fontWeight: 700, marginBottom: "10px" }}>
            Team Productivity
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {memberProductivity.map((row) => (
              <div
                key={row.name}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "8px 10px",
                  borderRadius: "8px",
                  backgroundColor: "#ffffff",
                  border: "1px solid #e2e8f0",
                  fontSize: "12px",
                }}
              >
                <strong style={{ color: "#0f172a" }}>{row.name}</strong>
                <span style={{ color: "#475569" }}>
                  {row.completed}/{row.assigned} done ({row.rate}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
