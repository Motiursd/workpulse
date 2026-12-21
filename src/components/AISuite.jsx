import React, { useState } from 'react';

const TABS = [
  { id: 'plan', label: '23. Plan Generator' },
  { id: 'assign', label: '24. Task Assignment' },
  { id: 'risk', label: '25. Deadline Risk' },
  { id: 'summary', label: '26. Project Summary' },
  { id: 'notes', label: '27. Meeting Notes' },
  { id: 'workload', label: '28. Workload Analysis' },
  { id: 'recs', label: '29. Productivity Recs' },
  { id: 'report', label: '30. Report Generator' },
];

export default function AISuite({ workspaceId = 'default', authToken = '' }) {
  const [activeTab, setActiveTab] = useState('plan');
  const [goal, setGoal] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [transcript, setTranscript] = useState('');
  const [reportTitle, setReportTitle] = useState('Sprint AI Report');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const headers = {
    'Content-Type': 'application/json',
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
  };

  async function callAi(path, body) {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/v1/ai${path}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ workspaceId, ...body }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'AI request failed');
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

      {activeTab === 'plan' && (
        <div className="space-y-2">
          <input
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder="Project goal (e.g., Ship v1 release)"
            className="w-full border rounded px-3 py-2"
          />
          <button
            type="button"
            disabled={loading || !goal.trim()}
            onClick={() => callAi('/plans/generate', { goal, durationWeeks: 4 })}
            className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
          >
            Generate Plan
          </button>
        </div>
      )}

      {activeTab === 'assign' && (
        <div className="space-y-2">
          <input
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder="Task title"
            className="w-full border rounded px-3 py-2"
          />
          <button
            type="button"
            disabled={loading || !taskTitle.trim()}
            onClick={() =>
              callAi('/assignments/recommend', {
                taskTitle,
                requiredSkills: ['react', 'node'],
              })
            }
            className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
          >
            Recommend Assignee
          </button>
        </div>
      )}

      {activeTab === 'risk' && (
        <button
          type="button"
          disabled={loading}
          onClick={() =>
            callAi('/risks/predict', {
              totalTasks: 20,
              remainingTasks: 9,
              blockedTasks: 2,
              daysRemaining: 4,
              avgDailyCapacity: 2,
            })
          }
          className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
        >
          Predict Deadline Risk
        </button>
      )}

      {activeTab === 'summary' && (
        <button
          type="button"
          disabled={loading}
          onClick={() =>
            callAi('/summaries/generate', {
              projectName: 'WorkPulse',
              periodLabel: 'Sprint 4',
              completedCount: 12,
              inProgressCount: 4,
              blockers: ['CI line endings'],
            })
          }
          className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
        >
          Generate Summary
        </button>
      )}

      {activeTab === 'notes' && (
        <div className="space-y-2">
          <textarea
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Paste meeting notes or action items..."
            rows={3}
            className="w-full border rounded px-3 py-2"
          />
          <button
            type="button"
            disabled={loading || !transcript.trim()}
            onClick={() =>
              callAi('/meetings/generate', {
                meetingTitle: 'Daily Standup',
                transcript,
                participants: ['Motiur', 'Team'],
              })
            }
            className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
          >
            Generate Notes
          </button>
        </div>
      )}

      {activeTab === 'workload' && (
        <button
          type="button"
          disabled={loading}
          onClick={() =>
            callAi('/workloads/analyze', {
              members: [
                { userId: 'dev_1', assignedPoints: 24, capacityPoints: 20 },
                { userId: 'dev_2', assignedPoints: 10, capacityPoints: 20 },
              ],
            })
          }
          className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
        >
          Analyze Workload
        </button>
      )}

      {activeTab === 'recs' && (
        <button
          type="button"
          disabled={loading}
          onClick={() =>
            callAi('/recommendations/generate', {
              focusArea: 'delivery',
              avgCycleTimeDays: 4,
              avgReviewWaitHours: 14,
              wipCount: 6,
            })
          }
          className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
        >
          Get Recommendations
        </button>
      )}

      {activeTab === 'report' && (
        <div className="space-y-2">
          <input
            value={reportTitle}
            onChange={(e) => setReportTitle(e.target.value)}
            className="w-full border rounded px-3 py-2"
          />
          <button
            type="button"
            disabled={loading || !reportTitle.trim()}
            onClick={() =>
              callAi('/reports/generate', {
                title: reportTitle,
                reportType: 'executive',
                periodLabel: 'current-week',
                metrics: { completedTasks: 18, openTasks: 5, blockedTasks: 1 },
              })
            }
            className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
          >
            Generate Report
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
