import React, { useEffect, useState } from "react";

const STORAGE_KEY = "workpulse_workspace_settings_v1";

const DEFAULT_SETTINGS = {
  workspaceName: "WorkPulse Workspace",
  workspaceSlug: "workpulse-core",
  defaultPriority: "Medium",
  emailNotifications: true,
  deadlineReminders: true,
  compactCards: false,
};

function loadInitialSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function Settings() {
  const initial = loadInitialSettings();

  const [workspaceName, setWorkspaceName] = useState(initial.workspaceName);
  const [workspaceSlug, setWorkspaceSlug] = useState(initial.workspaceSlug);
  const [defaultPriority, setDefaultPriority] = useState(initial.defaultPriority);
  const [emailNotifications, setEmailNotifications] = useState(
    initial.emailNotifications
  );
  const [deadlineReminders, setDeadlineReminders] = useState(
    initial.deadlineReminders
  );
  const [compactCards, setCompactCards] = useState(initial.compactCards);
  const [savedNotice, setSavedNotice] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          workspaceName,
          workspaceSlug,
          defaultPriority,
          emailNotifications,
          deadlineReminders,
          compactCards,
        })
      );
    } catch {
      // Ignore storage quota or privacy mode errors
    }
  }, [
    workspaceName,
    workspaceSlug,
    defaultPriority,
    emailNotifications,
    deadlineReminders,
    compactCards,
  ]);

  const handleSave = (e) => {
    e.preventDefault();
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          workspaceName,
          workspaceSlug,
          defaultPriority,
          emailNotifications,
          deadlineReminders,
          compactCards,
        })
      );
      setSavedNotice("Workspace settings saved to browser storage.");
    } catch {
      setSavedNotice("Settings updated in current session.");
    }
    setTimeout(() => setSavedNotice(""), 3000);
  };

  const handleReset = () => {
    setWorkspaceName(DEFAULT_SETTINGS.workspaceName);
    setWorkspaceSlug(DEFAULT_SETTINGS.workspaceSlug);
    setDefaultPriority(DEFAULT_SETTINGS.defaultPriority);
    setEmailNotifications(DEFAULT_SETTINGS.emailNotifications);
    setDeadlineReminders(DEFAULT_SETTINGS.deadlineReminders);
    setCompactCards(DEFAULT_SETTINGS.compactCards);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setSavedNotice("Reset to default workspace settings.");
    setTimeout(() => setSavedNotice(""), 3000);
  };

  return (
    <div style={{ padding: "28px", maxWidth: "900px" }}>
      <div style={{ marginBottom: "24px" }}>
        <h1 style={{ margin: 0, fontSize: "26px", color: "#0f172a" }}>
          Settings
        </h1>
        <p style={{ margin: "6px 0 0", color: "#475569" }}>
          Configure workspace details, task defaults, and notification preferences.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        style={{
          backgroundColor: "#ffffff",
          border: "1px solid #e2e8f0",
          borderRadius: "12px",
          padding: "24px",
          display: "flex",
          flexDirection: "column",
          gap: "20px",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: "16px",
          }}
        >
          <label style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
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
              }}
            />
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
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
              }}
            />
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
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
            style={{ display: "flex", alignItems: "center", gap: "10px", cursor: "pointer" }}
          >
            <input
              type="checkbox"
              checked={emailNotifications}
              onChange={(e) => setEmailNotifications(e.target.checked)}
            />
            <span style={{ color: "#334155" }}>
              Notify team members on task status and assignment changes
            </span>
          </label>

          <label
            style={{ display: "flex", alignItems: "center", gap: "10px", cursor: "pointer" }}
          >
            <input
              type="checkbox"
              checked={deadlineReminders}
              onChange={(e) => setDeadlineReminders(e.target.checked)}
            />
            <span style={{ color: "#334155" }}>
              Send reminders ahead of milestone and sprint deadlines
            </span>
          </label>

          <label
            style={{ display: "flex", alignItems: "center", gap: "10px", cursor: "pointer" }}
          >
            <input
              type="checkbox"
              checked={compactCards}
              onChange={(e) => setCompactCards(e.target.checked)}
            />
            <span style={{ color: "#334155" }}>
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