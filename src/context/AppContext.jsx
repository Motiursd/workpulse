import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "./AuthContext";
import { useToast } from "./ToastContext";

const AppContext = createContext(null);

const API_BASE = import.meta.env.VITE_API_URL || "";
const ADMIN_EMAIL = "motiur0883@gmail.com";

function formatActionLabel(entity, action, item) {
  const title = item?.title || item?.name || "an item";
  const actor = item?.assignee || item?.userEmail || "Team Member";
  const target = entity === "project" ? "Project" : "Task";

  if (action === "created") {
    return `${actor} created ${target} "${title}"`;
  }
  if (action === "status-updated") {
    return `${actor} marked ${target} "${title}" as ${item?.status || "Updated"}`;
  }
  if (action === "updated") {
    return `${actor} updated ${target} "${title}"`;
  }
  if (action === "deleted") {
    return `A ${target.toLowerCase()} was removed`;
  }
  return `${actor} updated ${target} "${title}"`;
}

export function AppProvider({ children }) {
  const auth = useAuth();
  const toast = useToast();
  const user = auth?.user;

  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [activityLogs, setActivityLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const isFirstLoadRef = useRef(true);

  const pushActivity = useCallback((entry) => {
    setActivityLogs((prev) => [
      {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        message: entry.message,
        entity: entry.entity || "system",
        action: entry.action || "updated",
        actor: entry.actor || "Team Member",
        userEmail: entry.userEmail || "",
        timestamp: entry.timestamp || new Date().toISOString(),
      },
      ...prev.slice(0, 29),
    ]);
  }, []);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [projRes, taskRes] = await Promise.all([
        fetch(`${API_BASE}/api/projects`),
        fetch(`${API_BASE}/api/tasks`),
      ]);

      if (!projRes.ok || !taskRes.ok) {
        throw new Error("Failed to sync workspace data from server.");
      }

      const [projData, taskData] = await Promise.all([
        projRes.json(),
        taskRes.json(),
      ]);

      const nextProjects = Array.isArray(projData) ? projData : [];
      const nextTasks = Array.isArray(taskData) ? taskData : [];

      setProjects(nextProjects);
      setTasks(nextTasks);

      if (isFirstLoadRef.current) {
        isFirstLoadRef.current = false;
        const seededLogs = [
          ...nextTasks.slice(0, 4).map((t) => ({
            id: `seed-task-${t.id}`,
            message: `${t.assignee || t.userEmail || "Member"} • Task "${t.title}" (${t.status})`,
            entity: "task",
            action: "synced",
            actor: t.assignee || "Team Member",
            userEmail: t.userEmail || "",
            timestamp: t.updatedAt || new Date().toISOString(),
          })),
          ...nextProjects.slice(0, 3).map((p) => ({
            id: `seed-proj-${p.id}`,
            message: `${p.assignee || p.userEmail || "Member"} • Project "${p.name || p.title}" (${p.status})`,
            entity: "project",
            action: "synced",
            actor: p.assignee || "Team Member",
            userEmail: p.userEmail || "",
            timestamp: p.updatedAt || new Date().toISOString(),
          })),
        ].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

        setActivityLogs(seededLogs);
      }
    } catch (err) {
      setError(err?.message || "Unable to load workspace data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Real-time Server-Sent Events (SSE) subscription
  useEffect(() => {
    const streamUrl = `${API_BASE}/api/live/stream`;
    const eventSource = new EventSource(streamUrl);

    const handleLiveUpdate = (event) => {
      try {
        const payload = JSON.parse(event.data || "{}");
        const { entity, action, item } = payload;

        const message = formatActionLabel(entity, action, item);
        pushActivity({
          message,
          entity,
          action,
          actor: item?.assignee || "Team Member",
          userEmail: item?.userEmail || "",
          timestamp: new Date(payload.timestamp || Date.now()).toISOString(),
        });

        const currentEmail = String(user?.email || "").trim().toLowerCase();
        const actorEmail = String(item?.userEmail || "").trim().toLowerCase();

        if (actorEmail && currentEmail && actorEmail !== currentEmail) {
          if (typeof toast?.showToast === "function") {
            toast.showToast(`Live: ${message}`, "info");
          } else if (typeof toast?.info === "function") {
            toast.info(`Live: ${message}`);
          }
        }

        refreshAll();
      } catch {
        refreshAll();
      }
    };

    eventSource.addEventListener("live-update", handleLiveUpdate);

    return () => {
      eventSource.removeEventListener("live-update", handleLiveUpdate);
      eventSource.close();
    };
  }, [refreshAll, pushActivity, toast, user?.email]);

  const addProject = useCallback(
    async (projectInput) => {
      const payload = {
        ...projectInput,
        userId: user?.id || "",
        userEmail: user?.email || "",
        assignee: user?.name || "Team Member",
      };

      const res = await fetch(`${API_BASE}/api/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error("Failed to create project.");
      const created = await res.json();
      setProjects((prev) => [created, ...prev]);
      return created;
    },
    [user]
  );

  const updateProject = useCallback(async (id, updates) => {
    const res = await fetch(`${API_BASE}/api/projects/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });
    if (!res.ok) throw new Error("Failed to update project.");
    const updated = await res.json();
    setProjects((prev) => prev.map((p) => (p.id === id ? updated : p)));
    return updated;
  }, []);

  const deleteProject = useCallback(async (id) => {
    const res = await fetch(`${API_BASE}/api/projects/${id}`, {
      method: "DELETE",
    });
    if (!res.ok) throw new Error("Failed to delete project.");
    setProjects((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const addTask = useCallback(
    async (taskInput) => {
      const payload = {
        ...taskInput,
        userId: user?.id || "",
        userEmail: user?.email || "",
        assignee: user?.name || "Team Member",
      };

      const res = await fetch(`${API_BASE}/api/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error("Failed to create task.");
      const created = await res.json();
      setTasks((prev) => [created, ...prev]);
      return created;
    },
    [user]
  );

  const changeTaskStatus = useCallback(async (id, status) => {
    const res = await fetch(`${API_BASE}/api/tasks/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) throw new Error("Failed to update task status.");
    const updated = await res.json();
    setTasks((prev) => prev.map((t) => (t.id === id ? updated : t)));
    return updated;
  }, []);

  const deleteTask = useCallback(
    async (id) => {
      const role = String(user?.role || "").trim().toLowerCase();
      const email = String(user?.email || "").trim().toLowerCase();
      const isAdmin = role === "admin" || email === ADMIN_EMAIL;

      if (!isAdmin) {
        throw new Error("Only Admin can delete tasks.");
      }

      const res = await fetch(`${API_BASE}/api/tasks/${id}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          "x-user-email": email,
          "x-user-role": role || "admin",
        },
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || "Failed to delete task.");
      }

      setTasks((prev) => prev.filter((t) => t.id !== id));
    },
    [user]
  );

  const value = useMemo(
    () => ({
      projects,
      tasks,
      activityLogs,
      loading,
      error,
      refreshAll,
      addProject,
      updateProject,
      deleteProject,
      addTask,
      changeTaskStatus,
      deleteTask,
    }),
    [
      projects,
      tasks,
      activityLogs,
      loading,
      error,
      refreshAll,
      addProject,
      updateProject,
      deleteProject,
      addTask,
      changeTaskStatus,
      deleteTask,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  return useContext(AppContext);
}

export default AppContext;