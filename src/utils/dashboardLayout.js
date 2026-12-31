export const AVAILABLE_WIDGETS = [
  {
    id: "kpi_summary",
    title: "KPI Summary",
    description: "Projects, tasks, completion rate, and overdue count",
    defaultVisible: true,
  },
  {
    id: "project_health",
    title: "Project Health Overview",
    description: "Health scores and risk badges across active projects",
    defaultVisible: true,
  },
  {
    id: "recent_activity",
    title: "Recent Activity",
    description: "Live SSE updates and workspace audit log",
    defaultVisible: true,
  },
  {
    id: "online_team",
    title: "Online Team",
    description: "Active members and presence count",
    defaultVisible: true,
  },
  {
    id: "notifications_preview",
    title: "Notifications Snapshot",
    description: "Unread count and quick inbox status",
    defaultVisible: false,
  },
];

export const DEFAULT_LAYOUT = AVAILABLE_WIDGETS.map((w, index) => ({
  id: w.id,
  visible: w.defaultVisible,
  order: index,
}));

function getStorageKey(workspaceId = "ws-default") {
  return `workpulse_dashboard_layout_${String(workspaceId || "ws-default")}`;
}

export function loadDashboardLayout(workspaceId = "ws-default") {
  if (typeof window === "undefined") return DEFAULT_LAYOUT;
  try {
    const raw = window.localStorage.getItem(getStorageKey(workspaceId));
    if (!raw) return DEFAULT_LAYOUT;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_LAYOUT;

    const byId = new Map(parsed.map((item) => [item?.id, item]));
    const merged = AVAILABLE_WIDGETS.map((widget, idx) => {
      const saved = byId.get(widget.id);
      return {
        id: widget.id,
        visible:
          typeof saved?.visible === "boolean"
            ? saved.visible
            : widget.defaultVisible,
        order: Number.isFinite(saved?.order) ? saved.order : idx,
      };
    });

    return merged.sort((a, b) => a.order - b.order);
  } catch {
    return DEFAULT_LAYOUT;
  }
}

export function saveDashboardLayout(workspaceId = "ws-default", layout = []) {
  if (typeof window === "undefined") return;
  try {
    const normalized = layout.map((item, idx) => ({
      id: item.id,
      visible: Boolean(item.visible),
      order: idx,
    }));
    window.localStorage.setItem(
      getStorageKey(workspaceId),
      JSON.stringify(normalized)
    );
  } catch {
    // ignore storage quota errors
  }
}
