import React, { useEffect, useState } from "react";
import { useApp } from "../context/AppContext";
import { useToast } from "../context/ToastContext";

const DEFAULT_SETTINGS = {
  workspaceName: "WorkPulse Workspace",
  workspaceSlug: "workpulse-core",
  defaultPriority: "Medium",
  emailNotifications: true,
  deadlineReminders: true,
  compactCards: false,
};

function Settings() {
  const {
    workspaceSettings,
    updateWorkspaceSettings,
    resetWorkspaceSettings,
  } = useApp();
  const toastContext = useToast?.() || {};
  const showToast = typeof toastContext.showToast === "function" ? toastContext.showToast : () => {};

  const mergedInitial = { ...DEFAULT_SETTINGS, ...(workspaceSettings || {}) };

  const [workspaceName, setWorkspaceName] = useState(mergedInitial.workspaceName);
  const [workspaceSlug, setWorkspaceSlug] = useState(mergedInitial.workspaceSlug);
  const [defaultPriority, setDefaultPriority] = useState(mergedInitial.defaultPriority);
  const [emailNotifications, setEmailNotifications] = useState(
    mergedInitial.emailNotifications
  );
  const [deadlineReminders, setDeadlineReminders] = useState(
    mergedInitial.deadlineReminders
  );
  const [compactCards, setCompactCards] = useState(mergedInitial.compactCards);
  const [savedNotice, setSavedNotice] = useState("");

  useEffect(() => {
    if (!workspaceSettings) return;
    setWorkspaceName(workspaceSettings.workspaceName ?? DEFAULT_SETTINGS.workspaceName);
    setWorkspaceSlug(workspaceSettings.workspaceSlug ?? DEFAULT_SETTINGS.workspaceSlug);
    setDefaultPriority(workspaceSettings.defaultPriority ?? DEFAULT_SETTINGS.defaultPriority);
    setEmailNotifications(
      workspaceSettings.emailNotifications ?? DEFAULT_SETTINGS.emailNotifications
    );
    setDeadlineReminders(
      workspaceSettings.deadlineReminders ?? DEFAULT_SETTINGS.deadlineReminders
    );
    setCompactCards(workspaceSettings.compactCards ?? DEFAULT_SETTINGS.compactCards);
  }, [workspaceSettings]);

  const buildPayload = () => ({
    workspaceName: String(workspaceName || "").trim() || DEFAULT_SETTINGS.workspaceName,
    workspaceSlug: String(workspaceSlug || "").trim() || DEFAULT_SETTINGS.workspaceSlug,
    defaultPriority,
    emailNotifications,
    deadlineReminders,
    compactCards,
  });

  const handleSave = async (e) => {
    e.preventDefault();
    const nextPayload = buildPayload();

    try {
      if (typeof updateWorkspaceSettings === "function") {
        await updateWorkspaceSettings(nextPayload);
      }
      setSavedNotice("Workspace settings synced to global state.");
      showToast("Workspace settings saved.", "info");
    } catch (err) {
      const msg = err?.message || "Failed to update settings.";
      setSavedNotice(msg);
      showToast(msg, "error");
    }
    setTimeout(() => setSavedNotice(""), 3000);
  };

  const handleReset = async () => {
    setWorkspaceName(DEFAULT_SETTINGS.workspaceName);
    setWorkspaceSlug(DEFAULT_SETTINGS.workspaceSlug);
    setDefaultPriority(DEFAULT_SETTINGS.defaultPriority);
    setEmailNotifications(DEFAULT_SETTINGS.emailNotifications);
    setDeadlineReminders(DEFAULT_SETTINGS.deadlineReminders);
    setCompactCards(DEFAULT_SETTINGS.compactCards);

    try {
      if (typeof resetWorkspaceSettings === "function") {
        await resetWorkspaceSettings();
      } else if (typeof updateWorkspaceSettings === "function") {
        await updateWorkspaceSettings(DEFAULT_SETTINGS);
      }
      setSavedNotice("Reset to default workspace settings.");
      showToast("Reset to default settings.", "info");
    } catch (err) {
      const msg = err?.message || "Failed to reset settings.";
      setSavedNotice(msg);
      showToast(msg, "error");
    }
    setTimeout(() => setSavedNotice(""), 3000);
  };

  return (
    <div
      style={{
        padding: "clamp(14px, 3vw, 28px)",
        maxWidth: "900px",
        width: "100%",
        minWidth: 0,
        boxSizing: "border-box",
      }}
    >
      <div style={{ marginBottom: "20px" }}>
        <h1 style={{ margin: 0, fontSize: "clamp(1.35rem, 2.5vw, 1.625rem)", color: "#0f172a" }}>
          Settings
        </h1>
        <p style={{ margin: "6px 0 0", color: "#475569", fontSize: "14px" }}>
          Configure workspace details, task defaults, and notification preferences.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        style={{
          backgroundColor: "#ffffff",
          border: "1px solid #e2e8f0",
          borderRadius: "12px",
          padding: "clamp(16px, 3vw, 24px)",
          display: "flex",
          flexDirection: "column",
          gap: "20px",
          width: "100%",
          minWidth: 0,
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))",
            gap: "16px",
          }}
        >
          <label style={{ display: "flex", flexDirection: "column", gap: "6px", minWidth: 0 }}>
            <span style={{ fontWeight: 600, fontSize: "14px", color: "#1e293b" }}>
              Workspace Name
            </span>
            <input
              type="text"
              value={workspaceName}
              onChange={(e) => setWorkspaceName(e.target.value)}
              style={{
                padding: "10px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                width: "100%",
                minWidth: 0,
                boxSizing: "border-box",
              }}
            />
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: "6px", minWidth: 0 }}>
            <span style={{ fontWeight: 600, fontSize: "14px", color: "#1e293b" }}>
              Workspace Identifier
            </span>
            <input
              type="text"
              value={workspaceSlug}
              onChange={(e) => setWorkspaceSlug(e.target.value)}
              style={{
                padding: "10px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                width: "100%",
                minWidth: 0,
                boxSizing: "border-box",
              }}
            />
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: "6px", minWidth: 0 }}>
            <span style={{ fontWeight: 600, fontSize: "14px", color: "#1e293b" }}>
              Default Task Priority
            </span>
            <select
              value={defaultPriority}
              onChange={(e) => setDefaultPriority(e.target.value)}
              style={{
                padding: "10px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                backgroundColor: "#ffffff",
                width: "100%",
                minWidth: 0,
                boxSizing: "border-box",
              }}
            >
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
            </select>
          </label>
        </div>

        <hr style={{ border: "none", borderTop: "1px solid #e2e8f0", margin: 0 }} />

        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <span style={{ fontWeight: 700, fontSize: "15px", color: "#0f172a" }}>
            Preferences & Alerts
          </span>

          <label
            style={{ display: "flex", alignItems: "flex-start", gap: "10px", cursor: "pointer" }}
          >
            <input
              type="checkbox"
              checked={emailNotifications}
              onChange={(e) => setEmailNotifications(e.target.checked)}
              style={{ marginTop: "3px", flexShrink: 0 }}
            />
            <span style={{ color: "#334155", fontSize: "14px" }}>
              Notify team members on task status and assignment changes
            </span>
          </label>

          <label
            style={{ display: "flex", alignItems: "flex-start", gap: "10px", cursor: "pointer" }}
          >
            <input
              type="checkbox"
              checked={deadlineReminders}
              onChange={(e) => setDeadlineReminders(e.target.checked)}
              style={{ marginTop: "3px", flexShrink: 0 }}
            />
            <span style={{ color: "#334155", fontSize: "14px" }}>
              Send reminders ahead of milestone and sprint deadlines
            </span>
          </label>

          <label
            style={{ display: "flex", alignItems: "flex-start", gap: "10px", cursor: "pointer" }}
          >
            <input
              type="checkbox"
              checked={compactCards}
              onChange={(e) => setCompactCards(e.target.checked)}
              style={{ marginTop: "3px", flexShrink: 0 }}
            />
            <span style={{ color: "#334155", fontSize: "14px" }}>
              Use compact spacing on list views
            </span>
          </label>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap",
            marginTop: "4px",
          }}
        >
          <button
            type="submit"
            style={{
              backgroundColor: "#2563eb",
              color: "#ffffff",
              border: "none",
              borderRadius: "8px",
              padding: "10px 18px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Save Settings
          </button>

          <button
            type="button"
            onClick={handleReset}
            style={{
              backgroundColor: "#ffffff",
              color: "#334155",
              border: "1px solid #cbd5e1",
              borderRadius: "8px",
              padding: "10px 16px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Reset Defaults
          </button>

          {savedNotice && (
            <span style={{ color: "#15803d", fontWeight: 600, fontSize: "14px" }}>
              {savedNotice}
            </span>
          )}
        </div>
      </form>
    </div>
  );
}

export default Settings;