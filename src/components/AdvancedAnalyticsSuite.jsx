import { useEffect, useState } from 'react';

const METRIC_OPTIONS = [
  'burndown',
  'velocity',
  'cost',
  'utilization',
  'timesheets',
  'billable_hours',
];

export default function AdvancedAnalyticsSuite({ projectId = 1 }) {
  const baseUrl = `/api/v1/projects/${projectId}/analytics`;

  const [burndown, setBurndown] = useState(null);
  const [velocity, setVelocity] = useState(null);
  const [cost, setCost] = useState(null);
  const [utilization, setUtilization] = useState(null);
  const [timesheets, setTimesheets] = useState({ totalHours: 0, entries: [] });
  const [billable, setBillable] = useState(null);
  const [reports, setReports] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  // 41. Timesheet form state
  const [memberName, setMemberName] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [hours, setHours] = useState('2');
  const [billableFlag, setBillableFlag] = useState(true);

  // 42. Hourly rate state
  const [rateInput, setRateInput] = useState('65');

  // 43. Custom report builder state
  const [reportName, setReportName] = useState('');
  const [groupBy, setGroupBy] = useState('sprint');
  const [selectedMetrics, setSelectedMetrics] = useState(['velocity', 'cost']);

  async function loadAllAnalytics() {
    setLoading(true);
    setError('');

    try {
      const [
        burndownRes,
        velocityRes,
        costRes,
        utilizationRes,
        timesheetsRes,
        billableRes,
        reportsRes,
      ] = await Promise.all([
        fetch(`${baseUrl}/burndown`),
        fetch(`${baseUrl}/velocity`),
        fetch(`${baseUrl}/cost`),
        fetch(`${baseUrl}/utilization`),
        fetch(`${baseUrl}/timesheets`),
        fetch(`${baseUrl}/billable-hours`),
        fetch(`${baseUrl}/reports`),
      ]);

      const [
        burndownData,
        velocityData,
        costData,
        utilizationData,
        timesheetsData,
        billableData,
        reportsData,
      ] = await Promise.all([
        burndownRes.json(),
        velocityRes.json(),
        costRes.json(),
        utilizationRes.json(),
        timesheetsRes.json(),
        billableRes.json(),
        reportsRes.json(),
      ]);

      setBurndown(burndownData);
      setVelocity(velocityData);
      setCost(costData);
      setUtilization(utilizationData);
      setTimesheets(timesheetsData);
      setBillable(billableData);
      if (billableData?.hourlyRate) {
        setRateInput(String(billableData.hourlyRate));
      }
      setReports(reportsData?.reports || []);
    } catch (err) {
      setError(err?.message || 'Failed to load analytics data');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAllAnalytics();
  }, [projectId]);

  async function handleAddTimesheet(e) {
    e.preventDefault();
    setStatusMessage('');

    const res = await fetch(`${baseUrl}/timesheets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        memberName,
        taskTitle,
        hours: Number(hours),
        billable: billableFlag,
      }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      setError(errData.error || 'Could not log timesheet');
      return;
    }

    setMemberName('');
    setTaskTitle('');
    setHours('2');
    setStatusMessage('Timesheet entry added.');
    await loadAllAnalytics();
  }

  async function handleTimesheetStatus(id, status) {
    setStatusMessage('');
    const res = await fetch(`${baseUrl}/timesheets/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setStatusMessage(`Timesheet #${id} marked as ${status}.`);
      await loadAllAnalytics();
    }
  }

  async function handleUpdateRate(e) {
    e.preventDefault();
    setStatusMessage('');
    const res = await fetch(`${baseUrl}/billable-hours/rate`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hourlyRate: Number(rateInput) }),
    });
    if (res.ok) {
      setStatusMessage('Hourly rate updated.');
      await loadAllAnalytics();
    }
  }

  function toggleMetric(metric) {
    setSelectedMetrics((prev) =>
      prev.includes(metric) ? prev.filter((m) => m !== metric) : [...prev, metric]
    );
  }

  async function handleCreateReport(e) {
    e.preventDefault();
    setStatusMessage('');
    const res = await fetch(`${baseUrl}/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: reportName,
        groupBy,
        metrics: selectedMetrics,
      }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      setError(errData.error || 'Could not create report');
      return;
    }

    setReportName('');
    setStatusMessage('Custom report saved.');
    await loadAllAnalytics();
  }

  async function handleDeleteReport(id) {
    const res = await fetch(`${baseUrl}/reports/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setStatusMessage(`Report #${id} deleted.`);
      await loadAllAnalytics();
    }
  }

  if (loading) {
    return <div className="p-4 text-sm">Loading Advanced Analytics...</div>;
  }

  return (
    <div className="space-y-6 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold">Advanced Analytics Suite</h2>
          <p className="text-xs opacity-75">Project #{projectId} · Features 37–43</p>
        </div>
        <button
          type="button"
          onClick={loadAllAnalytics}
          className="rounded border px-3 py-1.5 text-sm"
        >
          Refresh
        </button>
      </div>

      {error && <div className="rounded border border-red-400 p-2 text-sm text-red-600">{error}</div>}
      {statusMessage && (
        <div className="rounded border border-green-400 p-2 text-sm text-green-700">
          {statusMessage}
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <div className="rounded border p-3">
          <div className="text-xs opacity-70">Avg Sprint Velocity</div>
          <div className="text-lg font-semibold">{velocity?.averageVelocity ?? 0} pts</div>
        </div>
        <div className="rounded border p-3">
          <div className="text-xs opacity-70">Budget vs Actual</div>
          <div className="text-lg font-semibold">
            ${cost?.totalActual ?? 0} / ${cost?.totalBudget ?? 0}
          </div>
        </div>
        <div className="rounded border p-3">
          <div className="text-xs opacity-70">Avg Utilization</div>
          <div className="text-lg font-semibold">{utilization?.averageUtilizationPercent ?? 0}%</div>
        </div>
        <div className="rounded border p-3">
          <div className="text-xs opacity-70">Est. Billable Revenue</div>
          <div className="text-lg font-semibold">${billable?.estimatedRevenue ?? 0}</div>
        </div>
      </div>

      {/* 37. Burndown & 38. Velocity */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="rounded border p-4">
          <h3 className="mb-2 font-medium">37. Project Burndown Chart</h3>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b">
                <th className="py-1">Day</th>
                <th className="py-1">Ideal</th>
                <th className="py-1">Actual</th>
                <th className="py-1">Completed</th>
              </tr>
            </thead>
            <tbody>
              {(burndown?.series || []).map((row) => (
                <tr key={row.day} className="border-b">
                  <td className="py-1">{row.day}</td>
                  <td className="py-1">{row.idealRemaining}</td>
                  <td className="py-1">{row.actualRemaining}</td>
                  <td className="py-1">{row.completedPoints}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="rounded border p-4">
          <h3 className="mb-2 font-medium">38. Sprint Velocity Tracking</h3>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b">
                <th className="py-1">Sprint</th>
                <th className="py-1">Committed</th>
                <th className="py-1">Completed</th>
              </tr>
            </thead>
            <tbody>
              {(velocity?.sprints || []).map((row) => (
                <tr key={row.sprint} className="border-b">
                  <td className="py-1">{row.sprint}</td>
                  <td className="py-1">{row.committedPoints}</td>
                  <td className="py-1">{row.completedPoints}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      {/* 39. Cost & 40. Resource Utilization */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="rounded border p-4">
          <h3 className="mb-2 font-medium">39. Project Cost Tracking</h3>
          <p className="mb-2 text-xs opacity-75">Variance: {cost?.variancePercent ?? 0}%</p>
          <ul className="space-y-1 text-sm">
            {(cost?.breakdown || []).map((item) => (
              <li key={item.category} className="flex justify-between border-b py-1">
                <span>{item.category}</span>
                <span>
                  ${item.actual} / ${item.budget}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded border p-4">
          <h3 className="mb-2 font-medium">40. Resource Utilization Reports</h3>
          <ul className="space-y-1 text-sm">
            {(utilization?.members || []).map((member) => (
              <li key={member.memberId} className="flex justify-between border-b py-1">
                <span>
                  {member.name} ({member.status})
                </span>
                <span>
                  {member.allocatedHours}/{member.capacityHours}h ({member.utilizationPercent}%)
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* 41. Time Tracking & Timesheets */}
      <section className="rounded border p-4">
        <h3 className="mb-2 font-medium">
          41. Time Tracking & Timesheets (Total: {timesheets.totalHours}h)
        </h3>
        <form onSubmit={handleAddTimesheet} className="mb-3 flex flex-wrap gap-2 text-sm">
          <input
            value={memberName}
            onChange={(e) => setMemberName(e.target.value)}
            placeholder="Member name"
            className="rounded border px-2 py-1"
            required
          />
          <input
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder="Task title"
            className="rounded border px-2 py-1"
            required
          />
          <input
            type="number"
            step="0.5"
            min="0.5"
            max="24"
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            className="w-24 rounded border px-2 py-1"
            required
          />
          <label className="flex items-center gap-1 text-xs">
            <input
              type="checkbox"
              checked={billableFlag}
              onChange={(e) => setBillableFlag(e.target.checked)}
            />
            Billable
          </label>
          <button type="submit" className="rounded border px-3 py-1">
            Log Hours
          </button>
        </form>

        <div className="space-y-1 text-sm">
          {(timesheets.entries || []).map((entry) => (
            <div
              key={entry.id}
              className="flex flex-wrap items-center justify-between gap-2 border-b py-1"
            >
              <span>
                <strong>{entry.memberName}</strong> · {entry.taskTitle} · {entry.hours}h ·{' '}
                <em>{entry.status}</em>
              </span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => handleTimesheetStatus(entry.id, 'approved')}
                  className="rounded border px-2 py-0.5 text-xs"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => handleTimesheetStatus(entry.id, 'rejected')}
                  className="rounded border px-2 py-0.5 text-xs"
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 42. Billable Hours Tracking */}
      <section className="rounded border p-4">
        <h3 className="mb-2 font-medium">
          42. Billable Hours Tracking ({billable?.billableRatioPercent ?? 0}% billable)
        </h3>
        <form onSubmit={handleUpdateRate} className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <label className="text-xs">Hourly Rate ($):</label>
          <input
            type="number"
            min="1"
            value={rateInput}
            onChange={(e) => setRateInput(e.target.value)}
            className="w-28 rounded border px-2 py-1"
          />
          <button type="submit" className="rounded border px-3 py-1">
            Update Rate
          </button>
        </form>
        <div className="space-y-1 text-sm">
          {(billable?.members || []).map((m) => (
            <div key={m.memberId} className="flex justify-between border-b py-1">
              <span>{m.name}</span>
              <span>
                Billable: {m.billableHours}h | Non-billable: {m.nonBillableHours}h | $
                {m.billableAmount}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 43. Custom Report Builder */}
      <section className="rounded border p-4">
        <h3 className="mb-2 font-medium">43. Custom Report Builder</h3>
        <form onSubmit={handleCreateReport} className="mb-3 space-y-2 text-sm">
          <div className="flex flex-wrap gap-2">
            <input
              value={reportName}
              onChange={(e) => setReportName(e.target.value)}
              placeholder="Report name"
              className="rounded border px-2 py-1"
              required
            />
            <select
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value)}
              className="rounded border px-2 py-1"
            >
              <option value="sprint">Group by Sprint</option>
              <option value="project">Group by Project</option>
              <option value="member">Group by Member</option>
              <option value="date">Group by Date</option>
              <option value="status">Group by Status</option>
            </select>
            <button type="submit" className="rounded border px-3 py-1">
              Save Report
            </button>
          </div>
          <div className="flex flex-wrap gap-3 text-xs">
            {METRIC_OPTIONS.map((metric) => (
              <label key={metric} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={selectedMetrics.includes(metric)}
                  onChange={() => toggleMetric(metric)}
                />
                {metric}
              </label>
            ))}
          </div>
        </form>

        <div className="space-y-1 text-sm">
          {reports.map((report) => (
            <div
              key={report.id}
              className="flex flex-wrap items-center justify-between gap-2 border-b py-1"
            >
              <span>
                <strong>{report.name}</strong> ({report.groupBy}) · {report.metrics.join(', ')}
              </span>
              <div className="flex gap-2 text-xs">
                <a
                  href={`${baseUrl}/reports/${report.id}/export?format=json`}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded border px-2 py-0.5"
                >
                  JSON
                </a>
                <a
                  href={`${baseUrl}/reports/${report.id}/export?format=csv`}
                  className="rounded border px-2 py-0.5"
                >
                  CSV
                </a>
                <button
                  type="button"
                  onClick={() => handleDeleteReport(report.id)}
                  className="rounded border px-2 py-0.5"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
