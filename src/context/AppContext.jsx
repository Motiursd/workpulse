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

const viteEnv =
  typeof import.meta !== "undefined" && import.meta.env
    ? import.meta.env
    : {};

const RAW_API_URL = String(
  viteEnv.VITE_API_URL || viteEnv.VITE_API_BASE_URL || ""
).trim();

const ROLE_PERMISSIONS = {
  owner: new Set([
    "projects:read",
    "projects:write",
    "projects:delete",
    "tasks:read",
    "tasks:write",
    "tasks:delete",
    "team:read",
    "team:manage",
    "audit:read",
  ]),
  admin: new Set([
    "projects:read",
    "projects:write",
    "projects:delete",
    "tasks:read",
    "tasks:write",
    "tasks:delete",
    "team:read",
    "team:manage",
    "audit:read",
  ]),
  lead: new Set([
    "projects:read",
    "projects:write",
    "tasks:read",
    "tasks:write",
    "tasks:delete",
    "team:read",
  ]),
  member: new Set([
    "projects:read",
    "tasks:read",
    "tasks:write",
    "team:read",
  ]),
  viewer: new Set([
    "projects:read",
    "tasks:read",
    "team:read",
  ]),
};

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
    viteEnv.DEV &&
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
const HEARTBEAT_INTERVAL_MS = 40 * 1000;

function normalizeRole(role) {
  return String(role || "member").trim().toLowerCase();
}

function resolveEffectiveRole(user, workspaceRole = null) {
  return normalizeRole(
    workspaceRole ||
      user?.workspaceRole ||
      user?.workspace_role ||
      user?.role ||
      "member"
  );
}

function hasPermission(user, permission, workspaceRole = null) {
  if (!user) return false;

  const backendPerms = Array.isArray(user.permissions)
    ? user.permissions
    : Array.isArray(user.workspacePermissions)
      ? user.workspacePermissions
      : null;

  if (backendPerms) {
    return backendPerms.includes(permission);
  }

  const role = resolveEffectiveRole(user, workspaceRole);
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

function checkIsAdmin(user, workspaceRole = null) {
  const role = resolveEffectiveRole(user, workspaceRole);
  return role === "admin" || role === "owner";
}

function buildAuthHeaders(currentUser, includeJson = false, workspaceId = "") {
  const headers = {};
  if (includeJson) {
    headers["Content-Type"] = "application/json";
  }
  const email = String(currentUser?.email || "").trim().toLowerCase();
  const role = resolveEffectiveRole(currentUser);
  if (email) {
    headers["x-user-email"] = email;
  }
  if (role) {
    headers["x-user-role"] = role;
  }
  if (workspaceId) {
    headers["x-workspace-id"] = workspaceId;
  }
  return headers;
}

function getErrorMessage(data, fallback) {
  return data?.message || data?.error || fallback;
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
  const activeWorkspaceId = String(
    auth?.activeWorkspaceId ||
      user?.workspaceId ||
      user?.workspace_id ||
      ""
  ).trim();
  const activeWorkspaceRole = resolveEffectiveRole(
    user,
    auth?.workspaceRole || auth?.activeWorkspaceRole || null
  );

  const isAdmin = checkIsAdmin(user, activeWorkspaceRole);
  const canDeleteProject = hasPermission(user, "projects:delete", activeWorkspaceRole);
  const canDeleteTask = hasPermission(user, "tasks:delete", activeWorkspaceRole);
  const canManageTeam = hasPermission(user, "team:manage", activeWorkspaceRole);

  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [activityLogs, setActivityLogs] = useState([]);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [onlineCount, setOnlineCount] = useState(0);
  const [onlineMembersCount, setOnlineMembersCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const isFirstLoadRef = useRef(true);

  const requestApi = useCallback(
    async (path, options = {}) => {
      const includeJson = options.body !== undefined;
      const mergedHeaders = {
        ...buildAuthHeaders(user, includeJson, activeWorkspaceId),
        ...(options.headers || {}),
      };

      if (typeof apiRequest === "function") {
        return apiRequest(`${API_BASE}${path}`, {
          ...options,
          headers: mergedHeaders,
        });
      }

      const res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers: mergedHeaders,
      });
      const text = await res.text();
      const data = text ? JSON.parse(text) : null;
      if (!res.ok) {
        const err = new Error(
          getErrorMessage(data, `Request failed (${res.status})`)
        );
        err.status = res.status;
        err.data = data;
        throw err;
      }
      return data;
    },
    [user, activeWorkspaceId]
  );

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
    const payload = extractEntity(snapshot) || snapshot || {};
    const list = Array.isArray(payload?.onlineUsers) ? payload.onlineUsers : [];
    const members = list.filter(
      (u) => !checkIsAdmin(u)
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
      const data = await requestApi("/api/online-users", { method: "GET" });
      if (data) applyOnlineSnapshot(data);
    } catch {
      // ignore transient presence fetch error
    }
  }, [requestApi, applyOnlineSnapshot]);

  const sendHeartbeat = useCallback(
    async (currentUser) => {
      const email = String(currentUser?.email || "").trim().toLowerCase();
      if (!email) return;

      try {
        const data = await requestApi("/api/auth/heartbeat", {
          method: "POST",
          body: JSON.stringify({
            email,
            name: currentUser?.name || "",
            role: resolveEffectiveRole(currentUser, activeWorkspaceRole),
          }),
        });
        if (data) applyOnlineSnapshot(data);
      } catch {
        // ignore heartbeat network error
      }
    },
    [requestApi, applyOnlineSnapshot, activeWorkspaceRole]
  );

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [projData, taskData] = await Promise.all([
        requestApi("/api/projects", { method: "GET" }),
        requestApi("/api/tasks", { method: "GET" }),
      ]);

      const nextProjects = extractList(projData);
      const nextTasks = extractList(taskData);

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
  }, [requestApi, refreshOnlineUsers]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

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

  useEffect(() => {
    if (typeof EventSource === "undefined") {
      return undefined;
    }

    const params = new URLSearchParams();
    const token = getAuthToken();
    if (token) params.set("token", token);
    if (user?.email) params.set("email", String(user.email).trim().toLowerCase());
    if (user?.name) params.set("name", String(user.name).trim());
    if (activeWorkspaceRole) params.set("role", activeWorkspaceRole);
    if (activeWorkspaceId) params.set("workspaceId", activeWorkspaceId);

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
    activeWorkspaceRole,
    activeWorkspaceId,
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

      const data = await requestApi("/api/projects", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      const created = extractEntity(data);
      if (created) {
        setProjects((prev) => [created, ...prev]);
      }
      return created;
    },
    [requestApi, user]
  );

  const updateProject = useCallback(
    async (id, updates) => {
      const data = await requestApi(`/api/projects/${id}`, {
        method: "PATCH",
        body: JSON.stringify(updates),
      });

      const updated = extractEntity(data);
      if (updated) {
        setProjects((prev) => prev.map((p) => (p.id === id ? updated : p)));
      }
      return updated;
    },
    [requestApi]
  );

  const deleteProject = useCallback(
    async (id) => {
      await requestApi(`/api/projects/${id}`, {
        method: "DELETE",
      });
      setProjects((prev) => prev.filter((p) => p.id !== id));
    },
    [requestApi]
  );

  const addTask = useCallback(
    async (taskInput) => {
      const payload = {
        ...taskInput,
        userId: user?.id || "",
        userEmail: user?.email || "",
        assignee: user?.name || "Team Member",
      };

      const data = await requestApi("/api/tasks", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      const created = extractEntity(data);
      if (created) {
        setTasks((prev) => [created, ...prev]);
      }
      return created;
    },
    [requestApi, user]
  );

  const changeTaskStatus = useCallback(
    async (id, status) => {
      const data = await requestApi(`/api/tasks/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });

      const updated = extractEntity(data);
      if (updated) {
        setTasks((prev) => prev.map((t) => (t.id === id ? updated : t)));
      }
      return updated;
    },
    [requestApi]
  );

  const updateTaskStatus = changeTaskStatus;

  const deleteTask = useCallback(
    async (id) => {
      if (!hasPermission(user, "tasks:delete", activeWorkspaceRole)) {
        throw new Error("You do not have permission to delete tasks.");
      }

      await requestApi(`/api/tasks/${id}`, {
        method: "DELETE",
      });

      setTasks((prev) => prev.filter((t) => t.id !== id));
    },
    [requestApi, user, activeWorkspaceRole]
  );

  const value = useMemo(
    () => ({
      projects,
      tasks,
      activityLogs,
      onlineUsers,
      onlineCount,
      onlineMembersCount,
      activeWorkspaceId,
      activeWorkspaceRole,
      isAdmin,
      canDeleteProject,
      canDeleteTask,
      canManageTeam,
      hasPermission: (permission) =>
        hasPermission(user, permission, activeWorkspaceRole),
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
      activeWorkspaceId,
      activeWorkspaceRole,
      isAdmin,
      canDeleteProject,
      canDeleteTask,
      canManageTeam,
      user,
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

export { apiClient };
export default AppContext;
