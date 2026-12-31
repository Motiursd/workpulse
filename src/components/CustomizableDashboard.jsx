import React, { useEffect, useMemo, useState } from "react";
import { useApp } from "../context/AppContext";
import {
  AVAILABLE_WIDGETS,
  DEFAULT_LAYOUT,
  loadDashboardLayout,
  saveDashboardLayout,
} from "../utils/dashboardLayout";

const META_BY_ID = new Map(AVAILABLE_WIDGETS.map((w) => [w.id, w]));

export default function CustomizableDashboard() {
  const {
    activeWorkspaceId = "ws-default",
    projects = [],
    tasks = [],
    activityLogs = [],
    onlineUsers = [],
    onlineCount = 0,
    unreadNotificationsCount = 0,
  } = useApp() || {};

  const [editMode, setEditMode] = useState(false);
  const [layout, setLayout] = useState(() =>
    loadDashboardLayout(activeWorkspaceId)
  );

  useEffect(() => {
    setLayout(loadDashboardLayout(activeWorkspaceId));
  }, [activeWorkspaceId]);

  const updateLayout = (next) => {
    const ordered = next.map((item, idx) => ({ ...item, order: idx }));
    setLayout(ordered);
    saveDashboardLayout(activeWorkspaceId, ordered);
  };

  const moveWidget = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= layout.length) return;
    const copy = [...layout];
    const [removed] = copy.splice(index, 1);
    copy.splice(target, 0, removed);
    updateLayout(copy);
  };

  const toggleWidgetVisibility = (id) => {
    updateLayout(
      layout.map((item) =>
        item.id === id ? { ...item, visible: !item.visible } : item
      )
    );
  };

  const resetLayout = () => {
    updateLayout(DEFAULT_LAYOUT);
  };

  const stats = useMemo(() => {
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter((t) =>
      ["done", "completed", "closed"].includes(
        String(t?.status || "").toLowerCase()
      )
    ).length;
    const nowMs = Date.now();
    const overdueTasks = tasks.filter((t) => {
      const done = ["done", "completed", "closed"].includes(
        String(t?.status || "").toLowerCase()
      );
      const due = t?.dueDate || t?.due_date || t?.deadline;
      return !done && due && new Date(due).getTime() < nowMs;
    }).length;

    return {
      projectsCount: projects.length,
      totalTasks,
      completedTasks,
      overdueTasks,
    };
  }, [projects, tasks]);

  const renderWidgetBody = (id) => {
    switch (id) {
      case "kpi_summary":
        return (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
              <div className="text-xs text-slate-500">Projects</div>
              <div className="text-xl font-bold">{stats.projectsCount}</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
              <div className="text-xs text-slate-500">Tasks</div>
              <div className="text-xl font-bold">{stats.totalTasks}</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
              <div className="text-xs text-slate-500">Completed</div>
              <div className="text-xl font-bold">{stats.completedTasks}</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
              <div className="text-xs text-slate-500">Overdue</div>
              <div className="text-xl font-bold">{stats.overdueTasks}</div>
            </div>
          </div>
        );

      case "project_health":
        return projects.length === 0 ? (
          <div className="text-sm text-slate-500">No projects available.</div>
        ) : (
          <div className="space-y-2">
            {projects.slice(0, 5).map((p) => {
              const score = p?.health?.score ?? p?.progress ?? 0;
              const status = p?.health?.status ?? "Active";
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200/70 px-3 py-2 text-sm dark:border-slate-800"
                >
                  <span className="font-medium truncate">{p.name}</span>
                  <span className="text-xs text-slate-500 shrink-0 ml-2">
                    {status} · {score}/100
                  </span>
                </div>
              );
            })}
          </div>
        );

      case "recent_activity":
        return activityLogs.length === 0 ? (
          <div className="text-sm text-slate-500">No recent activity.</div>
        ) : (
          <ul className="space-y-2 text-sm">
            {activityLogs.slice(0, 5).map((log) => (
              <li
                key={log.id}
                className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5 last:border-none dark:border-slate-800"
              >
                <span className="truncate">{log.message}</span>
                <span className="text-xs text-slate-400 shrink-0">
                  {log.actor || ""}
                </span>
              </li>
            ))}
          </ul>
        );

      case "online_team":
        return (
          <div className="space-y-2">
            <div className="text-sm text-slate-500">
              Active now: <strong className="text-slate-900 dark:text-white">{onlineCount}</strong>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {onlineUsers.length === 0 ? (
                <span className="text-xs text-slate-400">No members online</span>
              ) : (
                onlineUsers.map((u, i) => (
                  <span
                    key={u.id || u.email || i}
                    className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs text-emerald-800"
                  >
                    {u.name || u.email}
                  </span>
                ))
              )}
            </div>
          </div>
        );

      case "notifications_preview":
        return (
          <div className="flex items-center justify-between text-sm">
            <span>Unread notifications</span>
            <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
              {unreadNotificationsCount}
            </span>
          </div>
        );

      default:
        return null;
    }
  };

  const visibleWidgets = layout.filter((item) => item.visible);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Customizable Dashboard</h2>
          <p className="text-xs text-slate-500">
            Add, remove, or reorder widgets for workspace {activeWorkspaceId}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {editMode && (
            <button
              type="button"
              onClick={resetLayout}
              className="rounded-lg border px-3 py-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Reset Default
            </button>
          )}
          <button
            type="button"
            onClick={() => setEditMode((prev) => !prev)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
              editMode
                ? "bg-blue-600 text-white"
                : "border hover:bg-slate-50 dark:hover:bg-slate-800"
            }`}
          >
            {editMode ? "Done Editing" : "Customize Layout"}
          </button>
        </div>
      </div>

      {editMode && (
        <div className="rounded-xl border border-dashed border-blue-300 bg-blue-50/40 p-3 dark:border-blue-800 dark:bg-blue-950/20">
          <div className="text-xs font-semibold mb-2">Toggle Widgets</div>
          <div className="flex flex-wrap gap-2">
            {layout.map((item) => {
              const meta = META_BY_ID.get(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleWidgetVisibility(item.id)}
                  className={`rounded-lg border px-3 py-1 text-xs ${
                    item.visible
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-slate-300 bg-white text-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  }`}
                >
                  {item.visible ? "✓ " : "+ "}
                  {meta?.title || item.id}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {visibleWidgets.map((item, idx) => {
          const meta = META_BY_ID.get(item.id);
          return (
            <section
              key={item.id}
              className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">{meta?.title || item.id}</h3>
                  {meta?.description && (
                    <p className="text-xs text-slate-500">{meta.description}</p>
                  )}
                </div>

                {editMode && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveWidget(idx, -1)}
                      className="rounded border px-2 py-0.5 text-xs disabled:opacity-40"
                      title="Move up"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={idx === visibleWidgets.length - 1}
                      onClick={() => moveWidget(idx, 1)}
                      className="rounded border px-2 py-0.5 text-xs disabled:opacity-40"
                      title="Move down"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleWidgetVisibility(item.id)}
                      className="rounded border px-2 py-0.5 text-xs text-rose-600"
                      title="Hide widget"
                    >
                      ✕
                    </button>
                  </div>
                )}
              </div>

              {renderWidgetBody(item.id)}
            </section>
          );
        })}
      </div>
    </div>
  );
}
