import React, { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useApp } from "../context/AppContext";
import { useToast } from "../context/ToastContext";
import "../styles/dashboard.css";
import "../styles/global.css";

const API_BASE = import.meta.env.VITE_API_URL || "";
const ADMIN_EMAIL = "motiur0883@gmail.com";
const SETTINGS_STORAGE_KEY = "workpulse_workspace_settings";

const DEFAULT_SETTINGS = {
  workspaceName: "WorkPulse Workspace",
  defaultPriority: "Medium",
  autoSyncLive: true,
  compactView: false,
};

function checkIsAdmin(user) {
  const role = String(user?.role || "").trim().toLowerCase();
  const email = String(user?.email || "").trim().toLowerCase();
  return role === "admin" || email === ADMIN_EMAIL;
}

function Settings() {
  const auth = useAuth();
  const app = useApp();
  const toast = useToast();

  const user = auth?.user;
  const isAdmin = checkIsAdmin(user);

  const [formState, setFormState] = useState(() => {
    try {
      const saved = localStorage.getItem(SETTINGS_STORAGE_KEY);
      return saved
        ? { ...DEFAULT_SETTINGS, ...JSON.parse(saved) }
        : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  const [savedNotice, setSavedNotice] = useState("");
  const [isResetting, setIsResetting] = useState(false);

  useEffect(() => {
    if (!savedNotice) return;
    const timer = setTimeout(() => setSavedNotice(""), 3000);
    return () => clearTimeout(timer);
  }, [savedNotice]);

  const notify = (message, type = "success") => {
    setSavedNotice(message);
    if (typeof toast?.showToast === "function") {
      toast.showToast(message, type);
    } else if (type === "error" && typeof toast?.error === "function") {
      toast.error(message);
    } else if (typeof toast?.info === "function") {
      toast.info(message);
    } else if (typeof toast?.success === "function") {
      toast.success(message);
    }
  };

  const handleFieldChange = (e) => {
    const { name, type, value, checked } = e.target;
    setFormState((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleSaveSettings = (e) => {
    e.preventDefault();
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(formState));
      notify("Settings saved successfully.", "success");
    } catch {
      notify("Failed to save settings.", "error");
    }
  };

  const handleResetDefaults = async () => {
    if (!isAdmin) {
      notify("Only Admin can reset defaults.", "error");
      return;
    }

    setIsResetting(true);
    try {
      setFormState(DEFAULT_SETTINGS);
      localStorage.setItem(
        SETTINGS_STORAGE_KEY,
        JSON.stringify(DEFAULT_SETTINGS)
      );

      const email = String(user?.email || ADMIN_EMAIL).trim().toLowerCase();
      const role = String(user?.role || "admin").trim().toLowerCase();

      const res = await fetch(`${API_BASE}/api/reset-defaults`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-email": email,
          "x-user-role": role || "admin",
        },
      });

      if (res.status === 403) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || "Forbidden: Admin access required.");
      }

      if (typeof app?.refreshAll === "function") {
        await app.refreshAll();
      }

      notify("Reset defaults completed.", "success");
    } catch (err) {
      notify(err?.message || "Failed to reset defaults.", "error");
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <section className="dashboard" aria-label="Workspace Settings">
      <div className="dashboard-heading">
        <div className="dashboard-heading__text">
          <h1>Settings</h1>
          <p className="dashboard-subtitle">
            Manage workspace preferences and account role access.
          </p>
        </div>
      </div>

      {savedNotice && (
        <div
          className="dashboard-card"
          role="status"
          style={{ marginBottom: "16px", padding: "12px 16px" }}
        >
          {savedNotice}
        </div>
      )}

      <form className="dashboard-card" onSubmit={handleSaveSettings}>
        <div style={{ marginBottom: "16px" }}>
          <label
            htmlFor="workspaceName"
            style={{ display: "block", fontWeight: 600, marginBottom: "6px" }}
          >
            Workspace Name
          </label>
          <input
            id="workspaceName"
            name="workspaceName"
            type="text"
            value={formState.workspaceName}
            onChange={handleFieldChange}
            style={{
              width: "100%",
              maxWidth: "420px",
              padding: "8px 12px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
            }}
          />
        </div>

        <div style={{ marginBottom: "16px" }}>
          <label
            htmlFor="defaultPriority"
            style={{ display: "block", fontWeight: 600, marginBottom: "6px" }}
          >
            Default Task Priority
          </label>
          <select
            id="defaultPriority"
            name="defaultPriority"
            value={formState.defaultPriority}
            onChange={handleFieldChange}
            style={{
              padding: "8px 12px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
            }}
          >
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
          </select>
        </div>

        <div style={{ marginBottom: "12px" }}>
          <label style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
            <input
              type="checkbox"
              name="autoSyncLive"
              checked={Boolean(formState.autoSyncLive)}
              onChange={handleFieldChange}
            />
            <span>Enable real-time live updates</span>
          </label>
        </div>

        <div style={{ marginBottom: "20px" }}>
          <label style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
            <input
              type="checkbox"
              name="compactView"
              checked={Boolean(formState.compactView)}
              onChange={handleFieldChange}
            />
            <span>Compact list layout</span>
          </label>
        </div>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <button type="submit" className="create-project-btn">
            Save Settings
          </button>

          {isAdmin && (
            <button
              type="button"
              disabled={isResetting}
              onClick={handleResetDefaults}
              style={{
                padding: "8px 14px",
                borderRadius: "8px",
                border: "1px solid #fecaca",
                backgroundColor: "#fef2f2",
                color: "#b91c1c",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {isResetting ? "Resetting..." : "Reset Defaults"}
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

export default Settings;