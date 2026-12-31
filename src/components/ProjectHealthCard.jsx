import React, { useMemo } from "react";
import { calculateProjectHealth } from "../utils/projectHealth";

const BADGE_STYLES = {
  Healthy: "bg-emerald-100 text-emerald-800 border-emerald-200",
  "At Risk": "bg-amber-100 text-amber-800 border-amber-200",
  Critical: "bg-rose-100 text-rose-800 border-rose-200",
};

const BAR_STYLES = {
  Healthy: "bg-emerald-500",
  "At Risk": "bg-amber-500",
  Critical: "bg-rose-500",
};

export default function ProjectHealthCard({ project, tasks = [] }) {
  const health = useMemo(
    () => calculateProjectHealth(project, tasks),
    [project, tasks]
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-xs uppercase tracking-wide text-slate-500">
            Project Health
          </div>
          <div className="text-2xl font-bold mt-0.5">{health.score} / 100</div>
        </div>
        <span
          className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${
            BADGE_STYLES[health.status] || BADGE_STYLES["At Risk"]
          }`}
        >
          {health.status}
        </span>
      </div>

      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div
          className={`h-full transition-all ${
            BAR_STYLES[health.status] || BAR_STYLES["At Risk"]
          }`}
          style={{ width: `${health.score}%` }}
        />
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
        <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
          <div className="font-semibold">{health.metrics.completedTasks}/{health.metrics.totalTasks}</div>
          <div className="text-slate-500">Done</div>
        </div>
        <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
          <div className="font-semibold">{health.metrics.overdueTasks}</div>
          <div className="text-slate-500">Overdue</div>
        </div>
        <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
          <div className="font-semibold">{health.metrics.blockedTasks}</div>
          <div className="text-slate-500">Blocked</div>
        </div>
      </div>

      {health.factors.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs text-slate-600 dark:text-slate-400">
          {health.factors.map((f) => (
            <li key={f.key} className="flex items-center justify-between">
              <span>• {f.label}</span>
              <span className="font-medium text-rose-600">{f.delta}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
