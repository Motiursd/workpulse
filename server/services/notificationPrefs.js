const STORAGE_KEY = "workpulse_notification_prefs_v1";

export const DEFAULT_NOTIFICATION_PREFS = {
  emailTaskAssigned: true,
  emailMentions: true,
  emailDueReminders: true,
  inAppSound: false,
  digestFrequency: "daily", // "realtime" | "daily" | "weekly" | "off"
  quietHoursEnabled: false,
  quietStart: "22:00",
  quietEnd: "07:00",
};

export function loadNotificationPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_NOTIFICATION_PREFS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_NOTIFICATION_PREFS, ...(parsed && typeof parsed === "object" ? parsed : {}) };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFS };
  }
}

export function saveNotificationPrefsLocal(prefs) {
  const merged = { ...DEFAULT_NOTIFICATION_PREFS, ...prefs };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // ignore quota errors
  }
  return merged;
}

export async function syncNotificationPrefsRemote(prefs) {
  try {
    const res = await fetch("/api/notifications/preferences", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(prefs),
    });
    return res.ok;
  } catch {
    return false;
  }
}
