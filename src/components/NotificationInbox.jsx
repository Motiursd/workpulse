import React, { useEffect, useState } from "react";
import { useApp } from "../context/AppContext";

export default function NotificationInbox() {
  const {
    notifications = [],
    unreadNotificationsCount = 0,
    notificationPreferences = {},
    refreshNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    archiveNotification,
    updateNotificationPreferences,
  } = useApp() || {};

  const [filter, setFilter] = useState("all"); // all | unread | archived
  const [showPrefs, setShowPrefs] = useState(false);

  useEffect(() => {
    refreshNotifications?.(filter);
  }, [filter, refreshNotifications]);

  const togglePref = async (key) => {
    const next = {
      ...notificationPreferences,
      [key]: !(notificationPreferences?.[key] ?? true),
    };
    await updateNotificationPreferences?.(next);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <h3 className="text-base font-semibold">Notification Inbox</h3>
          <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
            {unreadNotificationsCount} unread
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => markAllNotificationsRead?.()}
            className="rounded-lg border px-2.5 py-1 text-xs hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Mark all read
          </button>
          <button
            type="button"
            onClick={() => setShowPrefs((prev) => !prev)}
            className="rounded-lg border px-2.5 py-1 text-xs hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Preferences
          </button>
        </div>
      </div>

      <div className="mt-3 flex gap-2">
        {["all", "unread", "archived"].map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`rounded-lg px-3 py-1 text-xs capitalize ${
              filter === tab
                ? "bg-blue-600 text-white"
                : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {showPrefs && (
        <div className="mt-3 rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800">
          <div className="font-medium mb-2">Event Preferences</div>
          <div className="grid grid-cols-2 gap-2">
            {[
              ["task_assigned", "Task Assigned"],
              ["task_status", "Task Status Changes"],
              ["project_updates", "Project Updates"],
              ["mentions", "Mentions"],
              ["system", "System Alerts"],
            ].map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notificationPreferences?.[key] ?? true}
                  onChange={() => togglePref(key)}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      <div className="mt-3 space-y-2">
        {notifications.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-500">
            No notifications in {filter}.
          </div>
        ) : (
          notifications.map((n) => (
            <div
              key={n.id}
              className={`flex items-start justify-between gap-3 rounded-lg border p-3 ${
                n.isRead
                  ? "border-slate-200/70 bg-transparent dark:border-slate-800"
                  : "border-blue-200 bg-blue-50/50 dark:border-blue-900/60 dark:bg-blue-950/30"
              }`}
            >
              <div>
                <div className="text-sm font-medium">{n.title}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {n.type} · {n.createdAt ? new Date(n.createdAt).toLocaleString() : ""}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => markNotificationRead?.(n.id, !n.isRead)}
                  className="rounded border px-2 py-0.5 text-xs"
                >
                  {n.isRead ? "Unread" : "Read"}
                </button>
                <button
                  type="button"
                  onClick={() => archiveNotification?.(n.id, !n.isArchived)}
                  className="rounded border px-2 py-0.5 text-xs"
                >
                  {n.isArchived ? "Unarchive" : "Archive"}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
