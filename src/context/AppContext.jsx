import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import apiClient, { apiRequest, getAuthToken } from "../services/apiClient";
import { extractEntity, extractList } from "../services/responseNormalizer";

import { useAuth } from "./AuthContext";
import { useToast } from "./ToastContext";

const AppContext = createContext(null);

const DEFAULT_LOCAL_API = "http://localhost:5000";
const LIVE_FALLBACK_URL = "https://workpulse-app-2026.onrender.com";
const RAW_API_URL = String(
  import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || ""
).trim();

function sanitizeUrl(raw) {
  if (!raw) return "";
  const cleaned = String(raw)
    .split("](")[0]
    .replace(/[\[\]()\s]+/g, "")
    .replace(/\/api\/?$/i, "")
    .replace(/\/+$/, "");

  try {
    const parsed = new URL(cleaned);
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return "";
  }
}

function resolveApiBase() {
  const sanitized = sanitizeUrl(RAW_API_URL);
  if (sanitized) {
    return sanitized;
  }

  if (
    import.meta.env.DEV &&
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1")
  ) {
    return DEFAULT_LOCAL_API;
  }

  if (
    typeof window !== "undefined" &&
    window.location.hostname.endsWith(".onrender.com")
  ) {
    return LIVE_FALLBACK_URL;
  }

  return "";
}

const API_BASE = resolveApiBase();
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
    const payload =
      snapshot?.data && typeof snapshot.data === "object"
        ? snapshot.data
        : snapshot;
    const list = Array.isArray(payload?.onlineUsers) ? payload.onlineUsers : [];
    const members = list.filter(
      (u) => String(u?.role || "").trim().toLowerCase() !== "admin"
    );

    setOnlineUsers(list);
    setOnlineCount(
      typeof payload?.totalOnline === "number" ? payload.totalOnline : list.length
    );
    setOnlineMembersCount(
      typeof payload?.membersOnline === "number"
        ? payload.membersOnline
        : members.length
    );
  }, []);

  const refreshOnlineUsers = useCallback(async () => {
    try {
      const data = await apiClient.get("/online-users");
      if (data) applyOnlineSnapshot(data);
    } catch {
      // ignore transient presence fetch error
    }
  }, [applyOnlineSnapshot]);

  const sendHeartbeat = useCallback(
    async (currentUser) => {
      const email = String(currentUser?.email || "").trim().toLowerCase();
      if (!email) return;

      try {
        const data = await apiClient.post("/auth/heartbeat", {
          email,
          name: currentUser?.name || "",
          role: currentUser?.role || "member",
        });
        if (data) applyOnlineSnapshot(data);
      } catch {
        // ignore heartbeat network error
      }
    },
    [applyOnlineSnapshot]
  );

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [projPayload, taskPayload] = await Promise.all([
        apiClient.get("/projects"),
        apiClient.get("/tasks"),
      ]);

      const nextProjects = extractList(projPayload, ["projects", "items", "rows"]);
      const nextTasks = extractList(taskPayload, ["tasks", "items", "rows"]);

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
    const token = getAuthToken();
    if (token) params.set("token", token);
    if (user?.email) params.set("email", String(user.email).trim().toLowerCase());
    if (user?.name) params.set("name", String(user.name).trim());
    if (user?.role) params.set("role", String(user.role).trim());

    const queryString = params.toString();
    const streamUrl = `${API_BASE}/api/live/stream${
      queryString ? `?${queryString}` : ""
    }`;
    const eventSource = new EventSource(streamUrl, { withCredentials: true });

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

      const res = await apiClient.post("/projects", payload);
      const created = extractEntity(res, ["project"]);
      setProjects((prev) => [created, ...prev]);
      return created;
    },
    [user]
  );

  const updateProject = useCallback(async (id, updates) => {
    const res = await apiClient.patch(`/projects/${id}`, updates);
    const updated = extractEntity(res, ["project"]);
    setProjects((prev) =>
      prev.map((p) => (String(p.id) === String(id) ? { ...p, ...updated } : p))
    );
    return updated;
  }, []);

  const deleteProject = useCallback(async (id) => {
    await apiClient.delete(`/projects/${id}`);
    setProjects((prev) => prev.filter((p) => String(p.id) !== String(id)));
  }, []);

  const addTask = useCallback(
    async (taskInput) => {
      const payload = {
        ...taskInput,
        userId: user?.id || "",
        userEmail: user?.email || "",
        assignee: user?.name || "Team Member",
      };

      const res = await apiClient.post("/tasks", payload);
      const created = extractEntity(res, ["task"]);
      setTasks((prev) => [created, ...prev]);
      return created;
    },
    [user]
  );

  const updateTaskStatus = useCallback(async (id, status) => {
    const res = await apiRequest(`/tasks/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    const updated = extractEntity(res, ["task"]);
    setTasks((prev) =>
      prev.map((t) => (String(t.id) === String(id) ? { ...t, ...updated } : t))
    );
    return updated;
  }, []);

  const changeTaskStatus = updateTaskStatus;

  const deleteTask = useCallback(
    async (id) => {
      const role = String(user?.role || "").trim().toLowerCase();
      const email = String(user?.email || "").trim().toLowerCase();
      const allowed = role === "admin" || email === ADMIN_EMAIL;

      if (!allowed) {
        throw new Error("Only Admin can delete tasks.");
      }

      await apiClient.delete(`/tasks/${id}`);
      setTasks((prev) => prev.filter((t) => String(t.id) !== String(id)));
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
      updateTaskStatus,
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
      updateTaskStatus,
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
