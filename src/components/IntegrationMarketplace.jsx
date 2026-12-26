import React, { useCallback, useEffect, useState } from "react";
import { useApp } from "../context/AppContext";

const CONFIG_FIELDS = {
  google_calendar: { key: "calendarId", label: "Calendar ID", placeholder: "primary" },
  github: { key: "repo", label: "Repository", placeholder: "motiursd/workpulse" },
  slack: { key: "webhookUrl", label: "Webhook / Channel", placeholder: "#workpulse-alerts" },
};

export default function IntegrationMarketplace() {
  const { activeWorkspaceId = "ws-default", canManageTeam = false } = useApp() || {};

  const [items, setItems] = useState([]);
  const [logs, setLogs] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState("");

  const headers = {
    "Content-Type": "application/json",
    "x-workspace-id": activeWorkspaceId,
  };

  const loadIntegrations = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/integrations", {
        credentials: "include",
        headers: { "x-workspace-id": activeWorkspaceId },
      });
      const data = await res.json();
      const payload = data?.data || data || {};
      const list = Array.isArray(payload.items) ? payload.items : [];
      setItems(list);
      setLogs(Array.isArray(payload.logs) ? payload.logs : []);

      const nextDrafts = {};
      for (const item of list) {
        const field = CONFIG_FIELDS[item.id];
        if (field) nextDrafts[item.id] = item.config?.[field.key] || "";
      }
      setDrafts(nextDrafts);
    } catch {
      setMessage("Unable to load integrations.");
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    loadIntegrations();
  }, [loadIntegrations]);

  const handleConnect = async (provider) => {
    setBusyId(provider);
    setMessage("");
    try {
      const field = CONFIG_FIELDS[provider];
      const config = field ? { [field.key]: drafts[provider] || "" } : {};
      const res = await fetch(`/api/integrations/${provider}/connect`, {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({ config }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Connect failed");
      setMessage(`${provider} connected.`);
      await loadIntegrations();
    } catch (err) {
      setMessage(err.message || "Failed to connect.");
    } finally {
      setBusyId("");
    }
  };

  const handleDisconnect = async (provider) => {
    setBusyId(provider);
    setMessage("");
    try {
      const res = await fetch(`/api/integrations/${provider}/disconnect`, {
        method: "POST",
        credentials: "include",
        headers,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Disconnect failed");
      setMessage(`${provider} disconnected.`);
      await loadIntegrations();
    } catch (err) {
      setMessage(err.message || "Failed to disconnect.");
    } finally {
      setBusyId("");
    }
  };

  const handleSync = async (provider) => {
    setBusyId(provider);
    setMessage("");
    try {
      const res = await fetch(`/api/integrations/${provider}/sync`, {
        method: "POST",
        credentials: "include",
        headers,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Sync failed");
      setMessage(`${provider} synced.`);
      await loadIntegrations();
    } catch (err) {
      setMessage(err.message || "Failed to sync.");
    } finally {
      setBusyId("");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Integration Marketplace</h2>
          <p className="text-xs text-slate-500">
            Connect Google Calendar, GitHub, and Slack for {activeWorkspaceId}
          </p>
        </div>
        {message && <span className="text-xs text-blue-600">{message}</span>}
      </div>

      {loading && items.length === 0 ? (
        <div className="text-sm text-slate-500">Loading integrations...</div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {items.map((item) => {
            const connected = item.status === "connected";
            const field = CONFIG_FIELDS[item.id];
            const disabled = !canManageTeam || busyId === item.id;

            return (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">{item.name}</h3>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        connected
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{item.description}</p>

                  {field && (
                    <div className="mt-3">
                      <label className="block text-[11px] text-slate-500 mb-1">
                        {field.label}
                      </label>
                      <input
                        type="text"
                        value={drafts[item.id] || ""}
                        placeholder={field.placeholder}
                        disabled={!canManageTeam}
                        onChange={(e) =>
                          setDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                      />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => handleConnect(item.id)}
                    className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40"
                  >
                    {connected ? "Save Config" : "Connect"}
                  </button>

                  {connected && (
                    <>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleSync(item.id)}
                        className="rounded-lg border px-2.5 py-1.5 text-xs disabled:opacity-40"
                      >
                        Sync
                      </button>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleDisconnect(item.id)}
                        className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs text-rose-600 disabled:opacity-40"
                      >
                        Disconnect
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="text-sm font-semibold mb-2">Recent Sync Logs</h3>
        {logs.length === 0 ? (
          <div className="text-xs text-slate-500">No sync activity yet.</div>
        ) : (
          <ul className="space-y-1.5 text-xs">
            {logs.map((log) => (
              <li
                key={log.id}
                className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1 last:border-none dark:border-slate-800"
              >
                <span>
                  <strong>{log.provider}</strong>: {log.summary}
                </span>
                <span className="text-slate-400 shrink-0">
                  {log.createdAt ? new Date(log.createdAt).toLocaleString() : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
