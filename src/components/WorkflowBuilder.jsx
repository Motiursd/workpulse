import React, { useCallback, useEffect, useState } from "react";
import { useApp } from "../context/AppContext";

const TRIGGERS = [
  { value: "task_status_changed", label: "When Task Status Changes" },
  { value: "task_overdue", label: "When Task Becomes Overdue" },
  { value: "project_at_risk", label: "When Project Health Drops Below 45" },
];

const ACTIONS = [
  { value: "notify_inbox", label: "Send Inbox Notification" },
  { value: "post_slack", label: "Post to Slack" },
  { value: "assign_lead", label: "Escalate to Project Lead" },
];

export default function WorkflowBuilder() {
  const { activeWorkspaceId = "ws-default", canManageTeam = false } = useApp() || {};

  const [workflows, setWorkflows] = useState([]);
  const [runs, setRuns] = useState([]);
  const [name, setName] = useState("");
  const [triggerType, setTriggerType] = useState("task_status_changed");
  const [condField, setCondField] = useState("priority");
  const [condValue, setCondValue] = useState("High");
  const [actionType, setActionType] = useState("notify_inbox");
  const [statusMsg, setStatusMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const headers = {
    "Content-Type": "application/json",
    "x-workspace-id": activeWorkspaceId,
  };

  const loadWorkflows = useCallback(async () => {
    try {
      const res = await fetch("/api/workflows", {
        credentials: "include",
        headers: { "x-workspace-id": activeWorkspaceId },
      });
      const data = await res.json();
      const payload = data?.data || data || {};
      setWorkflows(Array.isArray(payload.items) ? payload.items : []);
      setRuns(Array.isArray(payload.runs) ? payload.runs : []);
    } catch {
      setStatusMsg("Unable to load workflows.");
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    loadWorkflows();
  }, [loadWorkflows]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setStatusMsg("");
    try {
      const res = await fetch("/api/workflows", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({
          name: name.trim(),
          enabled: true,
          graph: {
            trigger: { type: triggerType },
            conditions: [
              { id: "c-1", field: condField, operator: "equals", value: condValue },
            ],
            actions: [{ id: "a-1", type: actionType, target: "assignee" }],
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to create workflow");
      setName("");
      setStatusMsg("Workflow saved.");
      await loadWorkflows();
    } catch (err) {
      setStatusMsg(err.message || "Error saving workflow.");
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (wf) => {
    await fetch(`/api/workflows/${wf.id}`, {
      method: "PATCH",
      credentials: "include",
      headers,
      body: JSON.stringify({ enabled: !wf.enabled }),
    });
    await loadWorkflows();
  };

  const handleRun = async (wf) => {
    setBusy(true);
    try {
      await fetch(`/api/workflows/${wf.id}/run`, {
        method: "POST",
        credentials: "include",
        headers,
      });
      setStatusMsg(`Ran "${wf.name}".`);
      await loadWorkflows();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id) => {
    await fetch(`/api/workflows/${id}`, {
      method: "DELETE",
      credentials: "include",
      headers,
    });
    await loadWorkflows();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Visual Workflow Builder</h2>
          <p className="text-xs text-slate-500">
            Trigger → Condition → Action rules for {activeWorkspaceId}
          </p>
        </div>
        {statusMsg && <span className="text-xs text-blue-600">{statusMsg}</span>}
      </div>

      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 space-y-3"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Workflow name (e.g. Escalate High Priority)"
            disabled={!canManageTeam}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />

          <select
            value={triggerType}
            onChange={(e) => setTriggerType(e.target.value)}
            disabled={!canManageTeam}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          >
            {TRIGGERS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>

          <div className="flex gap-1.5">
            <select
              value={condField}
              onChange={(e) => setCondField(e.target.value)}
              disabled={!canManageTeam}
              className="w-1/2 rounded-lg border border-slate-300 px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="priority">Priority</option>
              <option value="status">Status</option>
              <option value="health_score">Health</option>
            </select>
            <input
              type="text"
              value={condValue}
              onChange={(e) => setCondValue(e.target.value)}
              disabled={!canManageTeam}
              className="w-1/2 rounded-lg border border-slate-300 px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <select
            value={actionType}
            onChange={(e) => setActionType(e.target.value)}
            disabled={!canManageTeam}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          >
            {ACTIONS.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            Flow: <strong>{triggerType}</strong> → if <strong>{condField} = {condValue}</strong> → <strong>{actionType}</strong>
          </span>
          <button
            type="submit"
            disabled={!canManageTeam || busy}
            className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white disabled:opacity-40"
          >
            Create Workflow
          </button>
        </div>
      </form>

      <div className="space-y-2">
        {workflows.length === 0 ? (
          <div className="rounded-xl border border-dashed p-6 text-center text-sm text-slate-500">
            No workflows configured yet.
          </div>
        ) : (
          workflows.map((wf) => (
            <div
              key={wf.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold">{wf.name}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] ${
                      wf.enabled
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {wf.enabled ? "Active" : "Paused"}
                  </span>
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {wf.graph?.trigger?.type} · {wf.graph?.conditions?.length || 0} condition(s) ·{" "}
                  {wf.graph?.actions?.length || 0} action(s)
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!canManageTeam || busy}
                  onClick={() => handleRun(wf)}
                  className="rounded-lg border px-3 py-1.5 text-xs disabled:opacity-40"
                >
                  Run Now
                </button>
                <button
                  type="button"
                  disabled={!canManageTeam}
                  onClick={() => handleToggle(wf)}
                  className="rounded-lg border px-3 py-1.5 text-xs disabled:opacity-40"
                >
                  {wf.enabled ? "Pause" : "Enable"}
                </button>
                <button
                  type="button"
                  disabled={!canManageTeam}
                  onClick={() => handleDelete(wf.id)}
                  className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs text-rose-600 disabled:opacity-40"
                >
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="text-sm font-semibold mb-2">Execution Log</h3>
        {runs.length === 0 ? (
          <div className="text-xs text-slate-500">No workflow runs yet.</div>
        ) : (
          <ul className="space-y-1.5 text-xs">
            {runs.map((r) => (
              <li
                key={r.id}
                className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1 last:border-none dark:border-slate-800"
              >
                <span>
                  <strong>[{r.status}]</strong> {r.summary}
                </span>
                <span className="text-slate-400 shrink-0">
                  {r.createdAt ? new Date(r.createdAt).toLocaleString() : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
