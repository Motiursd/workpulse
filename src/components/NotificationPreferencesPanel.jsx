import React, { useEffect, useState } from "react";
import {
  DEFAULT_NOTIFICATION_PREFS,
  loadNotificationPrefs,
  saveNotificationPrefsLocal,
  syncNotificationPrefsRemote,
} from "../services/notificationPrefs";
import { useToast } from "../context/ToastContext";

export default function NotificationPreferencesPanel() {
  const { showToast } = useToast() || {};
  const [prefs, setPrefs] = useState(() => loadNotificationPrefs());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/notifications/preferences", {
          credentials: "include",
        });
        if (!res.ok) return;
        const data = await res.json();
        const remote = data?.preferences || data;
        if (active && remote && typeof remote === "object") {
          const merged = saveNotificationPrefsLocal(remote);
          setPrefs(merged);
        }
      } catch {
        // keep local preferences
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const updateField = (key, value) => {
    setPrefs((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    const saved = saveNotificationPrefsLocal(prefs);
    const synced = await syncNotificationPrefsRemote(saved);
    setSaving(false);
    showToast?.(
      synced
        ? "Notification preferences saved & synced."
        : "Notification preferences saved locally.",
      "info"
    );
  };

  const handleReset = () => {
    const reset = saveNotificationPrefsLocal(DEFAULT_NOTIFICATION_PREFS);
    setPrefs(reset);
    showToast?.("Notification preferences reset to defaults.", "info");
  };

  return (
    <form onSubmit={handleSave} className="dashboard-card">
      <div className="card-header">
        <h3>Notification Preferences</h3>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14 }}>
          <input
            type="checkbox"
            checked={prefs.emailTaskAssigned}
            onChange={(e) => updateField("emailTaskAssigned", e.target.checked)}
          />
          Email me when a task is assigned
        </label>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14 }}>
          <input
            type="checkbox"
            checked={prefs.emailMentions}
            onChange={(e) => updateField("emailMentions", e.target.checked)}
          />
          Email me on @mentions in chat or docs
        </label>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14 }}>
          <input
            type="checkbox"
            checked={prefs.emailDueReminders}
            onChange={(e) => updateField("emailDueReminders", e.target.checked)}
          />
          Upcoming deadline reminders
        </label>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14 }}>
          <input
            type="checkbox"
            checked={prefs.inAppSound}
            onChange={(e) => updateField("inAppSound", e.target.checked)}
          />
          Play subtle sound for in-app alerts
        </label>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
          <label style={{ fontSize: 13, fontWeight: 600 }}>
            Digest Frequency:{" "}
            <select
              value={prefs.digestFrequency}
              onChange={(e) => updateField("digestFrequency", e.target.value)}
              style={{
                marginLeft: 6,
                padding: "6px 10px",
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                backgroundColor: "#ffffff",
              }}
            >
              <option value="realtime">Real-time</option>
              <option value="daily">Daily summary</option>
              <option value="weekly">Weekly digest</option>
              <option value="off">Off</option>
            </select>
          </label>

          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={prefs.quietHoursEnabled}
              onChange={(e) => updateField("quietHoursEnabled", e.target.checked)}
            />
            Quiet hours
          </label>

          {prefs.quietHoursEnabled && (
            <div style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
              <input
                type="time"
                value={prefs.quietStart}
                onChange={(e) => updateField("quietStart", e.target.value)}
              />
              <span>to</span>
              <input
                type="time"
                value={prefs.quietEnd}
                onChange={(e) => updateField("quietEnd", e.target.value)}
              />
            </div>
          )}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 8 }}>
          <button type="button" className="btn-secondary" onClick={handleReset}>
            Reset
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Saving..." : "Save Preferences"}
          </button>
        </div>
      </div>
    </form>
  );
}
