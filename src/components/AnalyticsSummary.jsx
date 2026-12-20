import React, { useMemo } from "react";
import { useApp } from "../context/AppContext";

function isDoneStatus(status, completed) {
  const value = String(status || "").toLowerCase();
  return value === "done" || value === "completed" || value === "shipped" || Boolean(completed);
}

function isInProgressStatus(status) {
  const value = String(status || "").toLowerCase();
  return value === "in-progress" || value === "in progress" || value === "doing" || value === "review";
}

function isOverdue(task) {
  if (isDoneStatus(task?.status, task?.completed)) return false;
  const due = task?.dueDate || task?.deadline;
  if (!due) return false;
  const parsed = new Date(due);
  if (Number.isNaN(parsed.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return parsed < today;
}

export default function AnalyticsSummary({ projects: propProjects, tasks: propTasks }) {
  const { projects: contextProjects, tasks: contextTasks } = useApp();
  const projects = propProjects ?? contextProjects ?? [];
  const tasks = propTasks ?? contextTasks ?? [];

  const stats = useMemo(() => {
    const totalProjects = projects.length;
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter((t) => isDoneStatus(t?.status, t?.completed)).length;
    const activeTasks = tasks.filter((t) => isInProgressStatus(t?.status)).length;
    const overdueTasks = tasks.filter((t) => isOverdue(t)).length;
    const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    return [
      {
        label: "Total Projects",
        value: totalProjects,
        sub: "Active workspace scope",
        accent: "#2563eb",
      },
      {
        label: "Total Tasks",
        value: totalTasks,
        sub: `${completedTasks} completed`,
        accent: "#7c3aed",
      },
      {
        label: "In Progress",
        value: activeTasks,
        sub: "Currently moving",
        accent: "#d97706",
      },
      {
        label: "Overdue Tasks",
        value: overdueTasks,
        sub: overdueTasks > 0 ? "Needs attention" : "All on track",
        accent: overdueTasks > 0 ? "#dc2626" : "#059669",
      },
      {
        label: "Completion Rate",
        value: `${completionRate}%`,
        sub: "Overall delivery",
        accent: "#16a34a",
        progress: completionRate,
      },
    ];
  }, [projects, tasks]);

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))",
        gap: "14px",
        marginBottom: "20px",
      }}
    >
      {stats.map((item) => (
        <div
          key={item.label}
          style={{
            padding: "16px",
            borderRadius: "12px",
            backgroundColor: "var(--bg-surface, #ffffff)",
            border: "1px solid var(--border-subtle, #e2e8f0)",
            borderLeft: `4px solid ${item.accent}`,
            boxShadow: "0 2px 8px rgba(15, 23, 42, 0.05)",
          }}
        >
          <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--text-muted, #475569)" }}>
            {item.label}
          </div>
          <div style={{ fontSize: "24px", fontWeight: 700, marginTop: "6px", color: "var(--text-primary, #0f172a)" }}>
            {item.value}
          </div>
          <div style={{ fontSize: "11px", color: "var(--text-muted, #64748b)", marginTop: "4px" }}>
            {item.sub}
          </div>
          {typeof item.progress === "number" && (
            <div
              style={{
                height: "6px",
                width: "100%",
                backgroundColor: "#e2e8f0",
                borderRadius: "999px",
                marginTop: "10px",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  height: "100%",
                  width: `${item.progress}%`,
                  backgroundColor: item.accent,
                  borderRadius: "999px",
                  transition: "width 0.3s ease",
                }}
              />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
