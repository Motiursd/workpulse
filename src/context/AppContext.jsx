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
import LiveProvider from "./LiveProvider";
const AppContext = createContext(null);

const API_BASE = import.meta.env.VITE_API_URL || "";
const ADMIN_EMAIL = "motiur0883@gmail.com";
const HEARTBEAT_INTERVAL_MS = 40 * 1000;

function checkIsAdmin(user) {
  const role = String(user?.role || "").trim().toLowerCase();
  const email = String(user?.email || "").trim().toLowerCase();
  return role === "admin" || email === ADMIN_EMAIL;
}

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
  if (
    import.meta.env.VITE_LIVE_WORKSPACE === "true"
  ) {
    return (
      <LiveProvider context={AppContext}>
        {children}
      </LiveProvider>
    );
  }

  return (
    <DefaultProvider>
      {children}
    </DefaultProvider>
  );
}

function DefaultProvider({ children }) {
  const auth = useAuth();
  const toast = useToast();
  const user = auth?.user;
  const isAdmin = checkIsAdmin(user);

  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [activityLogs, setActivityLogs] = useState([]);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [onlineCount, setOnlineCount] = useState(0);
  const [onlineMembersCount, setOnlineMembersCount] = useState(0);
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

  const applyOnlineSnapshot = useCallback((snapshot) => {
    const list = Array.isArray(snapshot?.onlineUsers) ? snapshot.onlineUsers : [];
    const members = list.filter(
      (u) => String(u?.role || "").trim().toLowerCase() !== "admin"
    );

    setOnlineUsers(list);
    setOnlineCount(
      typeof snapshot?.totalOnline === "number" ? snapshot.totalOnline : list.length
    );
    setOnlineMembersCount(
      typeof snapshot?.membersOnline === "number"
        ? snapshot.membersOnline
        : members.length
    );
  }, []);

  const refreshOnlineUsers = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/online-users`);
      if (!res.ok) return;
      const data = await res.json();
      applyOnlineSnapshot(data);
    } catch {
      // ignore transient presence fetch error
    }
  }, [applyOnlineSnapshot]);

  const sendHeartbeat = useCallback(async (currentUser) => {
    const email = String(currentUser?.email || "").trim().toLowerCase();
    if (!email) return;

    try {
      const res = await fetch(`${API_BASE}/api/auth/heartbeat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-email": email,
          "x-user-role": String(currentUser?.role || "member").trim().toLowerCase(),
        },
        body: JSON.stringify({
          email,
          name: currentUser?.name || "",
          role: currentUser?.role || "member",
        }),
      });
      if (res.ok) {
        const data = await res.json();
        applyOnlineSnapshot(data);
      }
    } catch {
      // ignore heartbeat network error
    }
  }, [applyOnlineSnapshot]);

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

      await refreshOnlineUsers();
    } catch (err) {
      setError(err?.message || "Unable to load workspace data.");
    } finally {
      setLoading(false);
    }
  }, [refreshOnlineUsers]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Presence heartbeat & tab close cleanup for logged-in user
  useEffect(() => {
    const email = String(user?.email || "").trim().toLowerCase();
    if (!email) return;

    sendHeartbeat(user);

    const intervalId = setInterval(() => {
      if (document.visibilityState === "visible") {
        sendHeartbeat(user);
      }
    }, HEARTBEAT_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        sendHeartbeat(user);
      }
    };

    const handlePageHide = () => {
      const payload = JSON.stringify({ email });
      if (typeof navigator?.sendBeacon === "function") {
        const blob = new Blob([payload], { type: "application/json" });
        navigator.sendBeacon(`${API_BASE}/api/auth/logout`, blob);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [user, sendHeartbeat]);

  // Real-time Server-Sent Events (SSE) subscription
  useEffect(() => {
    if (typeof EventSource === "undefined") {
      return undefined;
    }

    const params = new URLSearchParams();
    if (user?.email) params.set("email", String(user.email).trim().toLowerCase());
    if (user?.name) params.set("name", String(user.name).trim());
    if (user?.role) params.set("role", String(user.role).trim());

    const queryString = params.toString();
    const streamUrl = `${API_BASE}/api/live/stream${
      queryString ? `?${queryString}` : ""
    }`;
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

    const handleOnlineUsersUpdate = (event) => {
      try {
        const payload = JSON.parse(event.data || "{}");
        applyOnlineSnapshot(payload);
      } catch {
        refreshOnlineUsers();
      }
    };

    eventSource.addEventListener("live-update", handleLiveUpdate);
    eventSource.addEventListener("online-users", handleOnlineUsersUpdate);

    return () => {
      eventSource.removeEventListener("live-update", handleLiveUpdate);
      eventSource.removeEventListener("online-users", handleOnlineUsersUpdate);
      eventSource?.close();
    };
  }, [
    user?.email,
    user?.name,
    user?.role,
    refreshAll,
    refreshOnlineUsers,
    applyOnlineSnapshot,
    pushActivity,
    toast,
  ]);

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
      const allowed = role === "admin" || email === ADMIN_EMAIL;

      if (!allowed) {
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
      onlineUsers,
      onlineCount,
      onlineMembersCount,
      isAdmin,
      loading,
      error,
      refreshAll,
      refreshOnlineUsers,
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
      onlineUsers,
      onlineCount,
      onlineMembersCount,
      isAdmin,
      loading,
      error,
      refreshAll,
      refreshOnlineUsers,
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