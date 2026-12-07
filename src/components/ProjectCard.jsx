import React, { useState } from "react";

const STATUS_STYLES = {
  Completed: {
    bg: "#dcfce7",
    color: "#166534",
    border: "#86efac",
  },
  Active: {
    bg: "#e0e7ff",
    color: "#3730a3",
    border: "#a5b4fc",
  },
  "In Progress": {
    bg: "#dbeafe",
    color: "#1e40af",
    border: "#93c5fd",
  },
  Pending: {
    bg: "#fef3c7",
    color: "#92400e",
    border: "#fcd34d",
  },
};

export default function ProjectCard({ project, onSelect, onEdit, onDelete }) {
  const [hovered, setHovered] = useState(false);

  if (!project) return null;

  const title = project.name || project.title || "Untitled Project";
  const category = project.category || project.description || "General Workspace";
  const status = project.status || "In Progress";

  const lead =
    typeof project.lead === "string" && project.lead.trim()
      ? project.lead.trim()
      : "";
  const dueDate =
    project.dueDate || project.due_date || project.deadline || "";

  const rawProgress = Number(project.progress ?? 0);
  const progress = Number.isNaN(rawProgress)
    ? 0
    : Math.max(0, Math.min(100, rawProgress));

  const badgeStyle = STATUS_STYLES[status] || {
    bg: "#f1f5f9",
    color: "#334155",
    border: "#cbd5e1",
  };

  const progressBarColor =
    progress === 100 || status === "Completed" ? "#16a34a" : "#2563eb";

  return (
    <article
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        backgroundColor: "#ffffff",
        border: hovered ? "1px solid #cbd5e1" : "1px solid #e2e8f0",
        borderRadius: "12px",
        padding: "18px 20px",
        display: "flex",
        flexDirection: "column",
        gap: "14px",
        boxShadow: hovered
          ? "0 6px 16px rgba(15, 23, 42, 0.08)"
          : "0 1px 3px rgba(15, 23, 42, 0.05)",
        transform: hovered ? "translateY(-1px)" : "translateY(0)",
        transition: "transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease",
      }}
    >
      {/* Top Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: "12px",
        }}
      >
        <div style={{ minWidth: 0 }}>
          <h3
            onClick={() => onSelect && onSelect(project)}
            style={{
              margin: 0,
              fontSize: "17px",
              fontWeight: 600,
              color: "#0f172a",
              cursor: onSelect ? "pointer" : "default",
              wordBreak: "break-word",
            }}
          >
            {title}
          </h3>

          <p
            style={{
              margin: "4px 0 0",
              fontSize: "13px",
              color: "#64748b",
            }}
          >
            {category}
          </p>

          {(lead || dueDate) && (
            <div
              style={{
                marginTop: "6px",
                fontSize: "12px",
                color: "#475569",
                display: "flex",
                flexWrap: "wrap",
                gap: "10px",
              }}
            >
              {lead && (
                <span>
                  Lead: <strong style={{ color: "#1e293b" }}>{lead}</strong>
                </span>
              )}
              {dueDate && (
                <span>
                  Due: <strong style={{ color: "#1e293b" }}>{dueDate}</strong>
                </span>
              )}
            </div>
          )}
        </div>

        <span
          style={{
            padding: "4px 10px",
            borderRadius: "999px",
            fontSize: "12px",
            fontWeight: 600,
            backgroundColor: badgeStyle.bg,
            color: badgeStyle.color,
            border: `1px solid ${badgeStyle.border}`,
            whiteSpace: "nowrap",
          }}
        >
          {status}
        </span>
      </div>

      {/* Progress Section */}
      <div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: "12px",
            fontWeight: 600,
            color: "#475569",
            marginBottom: "6px",
          }}
        >
          <span>Progress</span>
          <span>{progress}%</span>
        </div>

        <div
          style={{
            width: "100%",
            height: "8px",
            backgroundColor: "#e2e8f0",
            borderRadius: "999px",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: `${progress}%`,
              height: "100%",
              backgroundColor: progressBarColor,
              borderRadius: "999px",
              transition: "width 0.25s ease",
            }}
          />
        </div>
      </div>

      {/* Action Buttons */}
      {(onEdit || onDelete || onSelect) && (
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: "8px",
            paddingTop: "8px",
            borderTop: "1px solid #f1f5f9",
          }}
        >
          {onSelect && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelect(project);
              }}
              style={{
                padding: "6px 12px",
                fontSize: "12px",
                fontWeight: 600,
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                backgroundColor: "#ffffff",
                color: "#0f172a",
                cursor: "pointer",
              }}
            >
              View
            </button>
          )}

          {onEdit && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEdit(project);
              }}
              style={{
                padding: "6px 12px",
                fontSize: "12px",
                fontWeight: 600,
                borderRadius: "8px",
                border: "1px solid #bfdbfe",
                backgroundColor: "#eff6ff",
                color: "#1d4ed8",
                cursor: "pointer",
              }}
            >
              Edit
            </button>
          )}

          {onDelete && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(project);
              }}
              style={{
                padding: "6px 12px",
                fontSize: "12px",
                fontWeight: 600,
                borderRadius: "8px",
                border: "1px solid #fecaca",
                backgroundColor: "#fef2f2",
                color: "#b91c1c",
                cursor: "pointer",
              }}
            >
              Delete
            </button>
          )}
        </div>
      )}
    </article>
  );
}