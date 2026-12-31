function normalizeStatus(status) {
  return String(status || "").trim().toLowerCase();
}

function isCompletedTask(task) {
  const s = normalizeStatus(task?.status);
  return s === "done" || s === "completed" || s === "closed";
}

function isBlockedTask(task) {
  const s = normalizeStatus(task?.status);
  return s === "blocked" || s === "stuck" || Boolean(task?.blocked);
}

function isOverdueTask(task, nowMs) {
  if (isCompletedTask(task)) return false;
  const rawDue = task?.dueDate || task?.due_date || task?.deadline;
  if (!rawDue) return false;
  const dueMs = new Date(rawDue).getTime();
  return Number.isFinite(dueMs) && dueMs < nowMs;
}

export function calculateProjectHealth(project = {}, tasks = [], now = new Date()) {
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const projectId = project?.id ?? project?._id;

  const projectTasks = Array.isArray(tasks)
    ? tasks.filter((t) => {
        const tProjId = t?.projectId ?? t?.project_id;
        if (projectId !== undefined && tProjId !== undefined) {
          return String(tProjId) === String(projectId);
        }
        return project?.name && t?.project
          ? String(t.project).toLowerCase() === String(project.name).toLowerCase()
          : false;
      })
    : [];

  const totalTasks = projectTasks.length;
  const completedTasks = projectTasks.filter(isCompletedTask).length;
  const blockedTasks = projectTasks.filter(isBlockedTask).length;
  const overdueTasks = projectTasks.filter((t) => isOverdueTask(t, nowMs)).length;

  let score = 100;
  const factors = [];

  // 1. Completion / progress alignment
  const derivedProgress =
    totalTasks > 0
      ? Math.round((completedTasks / totalTasks) * 100)
      : Number(project?.progress ?? 0);

  if (totalTasks > 0 && completedTasks === 0 && derivedProgress === 0) {
    score -= 10;
    factors.push({ key: "no_progress", label: "No completed tasks yet", delta: -10 });
  }

  // 2. Overdue tasks penalty (up to -35)
  if (overdueTasks > 0) {
    const overduePenalty = Math.min(35, overdueTasks * 10);
    score -= overduePenalty;
    factors.push({
      key: "overdue",
      label: `${overdueTasks} overdue task${overdueTasks > 1 ? "s" : ""}`,
      delta: -overduePenalty,
    });
  }

  // 3. Blocked tasks penalty (up to -30)
  if (blockedTasks > 0) {
    const blockedPenalty = Math.min(30, blockedTasks * 12);
    score -= blockedPenalty;
    factors.push({
      key: "blocked",
      label: `${blockedTasks} blocked task${blockedTasks > 1 ? "s" : ""}`,
      delta: -blockedPenalty,
    });
  }

  // 4. Project deadline proximity vs progress
  const rawDeadline = project?.dueDate || project?.due_date || project?.deadline;
  if (rawDeadline) {
    const dueMs = new Date(rawDeadline).getTime();
    if (Number.isFinite(dueMs)) {
      const daysLeft = Math.ceil((dueMs - nowMs) / (1000 * 60 * 60 * 24));
      if (daysLeft < 0 && derivedProgress < 100) {
        score -= 25;
        factors.push({
          key: "deadline_passed",
          label: `Deadline passed ${Math.abs(daysLeft)}d ago`,
          delta: -25,
        });
      } else if (daysLeft <= 7 && derivedProgress < 70) {
        score -= 15;
        factors.push({
          key: "deadline_tight",
          label: `Due in ${daysLeft}d with ${derivedProgress}% progress`,
          delta: -15,
        });
      }
    }
  }

  // 5. Workload concentration (single assignee carrying > 70% of open tasks)
  const openTasks = projectTasks.filter((t) => !isCompletedTask(t));
  if (openTasks.length >= 3) {
    const counts = new Map();
    for (const t of openTasks) {
      const owner = String(t?.assignee || t?.userEmail || "unassigned").toLowerCase();
      counts.set(owner, (counts.get(owner) || 0) + 1);
    }
    const maxLoad = Math.max(...counts.values());
    if (maxLoad / openTasks.length > 0.7) {
      score -= 10;
      factors.push({
        key: "workload_skew",
        label: "Open tasks heavily concentrated on one member",
        delta: -10,
      });
    }
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  const status =
    finalScore >= 75 ? "Healthy" : finalScore >= 45 ? "At Risk" : "Critical";

  return {
    score: finalScore,
    status,
    progress: derivedProgress,
    metrics: {
      totalTasks,
      completedTasks,
      blockedTasks,
      overdueTasks,
    },
    factors,
  };
}
