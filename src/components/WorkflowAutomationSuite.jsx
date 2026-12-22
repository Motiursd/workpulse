import React, { useState } from 'react';

const TABS = [
  { id: 'builder', label: '31. Workflow Builder' },
  { id: 'assign', label: '32. Auto Assignment' },
  { id: 'status', label: '33. Status Updates' },
  { id: 'reminder', label: '34. Reminders' },
  { id: 'approval', label: '35. Approvals' },
  { id: 'trigger', label: '36. Custom Triggers' },
];

export default function WorkflowAutomationSuite({ workspaceId = 'default', authToken = '' }) {
  const [activeTab, setActiveTab] = useState('builder');
  const [workflowName, setWorkflowName] = useState('');
  const [taskId, setTaskId] = useState('task_101');
  const [approverId, setApproverId] = useState('lead_1');
  const [triggerName, setTriggerName] = useState('pr.merged');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const headers = {
    'Content-Type': 'application/json',
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
  };

  async function callWorkflow(path, method, body) {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/v1/workflows${path}`, {
        method,
        headers,
        body: body ? JSON.stringify({ workspaceId, ...body }) : undefined,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Workflow request failed');
      setResult(json.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="space-y-4 p-4 rounded-lg border">
      <div className="flex flex-wrap gap-2">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setActiveTab(tab.id);
              setError('');
            }}
            className={`px-3 py-1.5 rounded text-sm border ${
              activeTab === tab.id ? 'font-semibold bg-slate-900 text-white' : ''
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'builder' && (
        <div className="space-y-2">
          <input
            value={workflowName}
            onChange={(e) => setWorkflowName(e.target.value)}
            placeholder="Workflow name (e.g., Auto-review on PR)"
            className="w-full border rounded px-3 py-2"
          />
          <button
            type="button"
            disabled={loading || !workflowName.trim()}
            onClick={() =>
              callWorkflow('/', 'POST', {
                name: workflowName,
                triggerType: 'pr_opened',
                actions: [{ type: 'set_status', value: 'in_review' }],
              })
            }
            className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
          >
            Create Workflow
          </button>
        </div>
      )}

      {activeTab === 'assign' && (
        <div className="space-y-2">
          <input
            value={taskId}
            onChange={(e) => setTaskId(e.target.value)}
            placeholder="Task ID"
            className="w-full border rounded px-3 py-2"
          />
          <button
            type="button"
            disabled={loading || !taskId.trim()}
            onClick={() => callWorkflow('/auto-assign/run', 'POST', { taskId })}
            className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
          >
            Auto-Assign Task
          </button>
        </div>
      )}

      {activeTab === 'status' && (
        <button
          type="button"
          disabled={loading}
          onClick={() =>
            callWorkflow('/status-updates/apply', 'POST', {
              taskId,
              currentStatus: 'in_progress',
              triggerEvent: 'pr_merged',
            })
          }
          className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
        >
          Apply Status Rule
        </button>
      )}

      {activeTab === 'reminder' && (
        <button
          type="button"
          disabled={loading}
          onClick={() =>
            callWorkflow('/reminders/schedule', 'POST', {
              taskId,
              recipientUserId: approverId,
              leadHours: 24,
              channel: 'in_app',
            })
          }
          className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
        >
          Schedule Reminder
        </button>
      )}

      {activeTab === 'approval' && (
        <div className="space-y-2">
          <input
            value={approverId}
            onChange={(e) => setApproverId(e.target.value)}
            placeholder="Approver user ID"
            className="w-full border rounded px-3 py-2"
          />
          <button
            type="button"
            disabled={loading || !approverId.trim()}
            onClick={() =>
              callWorkflow('/approvals', 'POST', {
                entityType: 'release',
                entityId: taskId,
                approverUserId: approverId,
                note: 'Ready for review',
              })
            }
            className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
          >
            Request Approval
          </button>
        </div>
      )}

      {activeTab === 'trigger' && (
        <div className="space-y-2">
          <input
            value={triggerName}
            onChange={(e) => setTriggerName(e.target.value)}
            placeholder="Trigger name"
            className="w-full border rounded px-3 py-2"
          />
          <button
            type="button"
            disabled={loading || !triggerName.trim()}
            onClick={() =>
              callWorkflow('/triggers/dispatch', 'POST', {
                triggerName,
                payload: { taskId },
                actions: [{ type: 'notify_team' }, { type: 'log_audit' }],
              })
            }
            className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
          >
            Dispatch Trigger
          </button>
        </div>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}
      {result && (
        <pre className="text-xs p-3 rounded bg-slate-950 text-slate-100 overflow-x-auto">
          {JSON.stringify(result, null, 2)}
        </pre>
      )}
    </section>
  );
}
