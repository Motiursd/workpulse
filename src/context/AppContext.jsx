import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { projectService } from "../services/projectService";
import { taskService } from "../services/taskService";

const AppContext = createContext(null);

const TEAM_STORAGE_KEY = "workpulse_team_members_v1";
const SETTINGS_STORAGE_KEY = "workpulse_workspace_settings_v1";
const EVENTS_STORAGE_KEY = "workpulse_events_v1";

const DEFAULT_TEAM_MEMBERS = [
  {
    id: 1,
    name: "Motiur Rahman",
    email: "motiur@workpulse.dev",
    role: "Frontend & Full-Stack Lead",
    department: "Engineering",
    status: "Active",
    activeTasks: 0,
  },
  {
    id: 2,
    name: "Estiak Ahmed",
    email: "estiak@workpulse.dev",
    role: "UI/UX & Frontend Developer",
    department: "Design & UI",
    status: "Active",
    activeTasks: 0,
  },
  {
    id: 3,
    name: "Nafis Chowdhury",
    email: "nafis@workpulse.dev",
    role: "QA & Documentation Specialist",
    department: "Quality & Ops",
    status: "On Leave",
    activeTasks: 0,
  },
];

const DEFAULT_WORKSPACE_SETTINGS = {
  workspaceName: "WorkPulse Workspace",
  workspaceSlug: "workpulse-core",
  defaultPriority: "Medium",
  emailNotifications: true,
  deadlineReminders: true,
  compactCards: false,
};

const DEFAULT_EVENTS = [
  {
    id: 1,
    title: "UI & Layout Architecture Review",
    project: "Website Development",
    owner: "Motiur Rahman",
    date: "2026-12-08",
    type: "Milestone",
  },
  {
    id: 2,
    title: "Sprint 2 Task & Status Workflow Demo",
    project: "WorkPulse Core Platform",
    owner: "Estiak Ahmed",
    date: "2026-12-10",
    type: "Sprint",
  },
];

function normalizeErrorMessage(err, fallback = "Something went wrong.") {
  if (!err) return fallback;
  if (typeof err === "string") return err;
  return err.message || fallback;
}

function loadTeamMembers() {
  try {
    const raw = localStorage.getItem(TEAM_STORAGE_KEY);
    if (!raw) return DEFAULT_TEAM_MEMBERS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : DEFAULT_TEAM_MEMBERS;
  } catch {
    return DEFAULT_TEAM_MEMBERS;
  }
}

function loadWorkspaceSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_WORKSPACE_SETTINGS;
    return { ...DEFAULT_WORKSPACE_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_WORKSPACE_SETTINGS;
  }
}

function loadEvents() {
  try {
    const raw = localStorage.getItem(EVENTS_STORAGE_KEY);
    if (!raw) return DEFAULT_EVENTS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_EVENTS;
  } catch {
    return DEFAULT_EVENTS;
  }
}

export function AppProvider({ children }) {
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [rawTeamMembers, setRawTeamMembers] = useState(loadTeamMembers);
  const [workspaceSettings, setWorkspaceSettings] =
    useState(loadWorkspaceSettings);
  const [events, setEvents] = useState(loadEvents);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem(TEAM_STORAGE_KEY, JSON.stringify(rawTeamMembers));
    } catch {
      // Ignore storage errors
    }
  }, [rawTeamMembers]);

  useEffect(() => {
    try {
      localStorage.setItem(
        SETTINGS_STORAGE_KEY,
        JSON.stringify(workspaceSettings)
      );
    } catch {
      // Ignore storage errors
    }
  }, [workspaceSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(EVENTS_STORAGE_KEY, JSON.stringify(events));
    } catch {
      // Ignore storage errors
    }
  }, [events]);

  const teamMembers = useMemo(() => {
    return rawTeamMembers.map((member) => {
      const normalizedName = member.name.trim().toLowerCase();
      const count = tasks.filter((task) => {
        const assignee = String(task?.assignee || "").trim().toLowerCase();
        const status = String(task?.status || "").trim().toLowerCase();
        const isDone =
          status === "completed" || status === "done" || Boolean(task?.completed);
        return assignee === normalizedName && !isDone;
      }).length;

      return {
        ...member,
        activeTasks: count,
      };
    });
  }, [rawTeamMembers, tasks]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [projList, taskList] = await Promise.all([
        projectService.getProjects(),
        taskService.getTasks(),
      ]);
      setProjects(Array.isArray(projList) ? projList : []);
      setTasks(Array.isArray(taskList) ? taskList : []);
    } catch (err) {
      setError(normalizeErrorMessage(err, "Failed to load workspace data."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const addProject = useCallback(async (data) => {
    setError(null);
    try {
      const created = await projectService.createProject(data);
      if (created) {
        setProjects((prev) => [created, ...prev]);
      }
      return created;
    } catch (err) {
      const message = normalizeErrorMessage(err, "Failed to create project.");
      setError(message);
      throw new Error(message);
    }
  }, []);

  const editProject = useCallback(async (id, updates) => {
    setError(null);
    try {
      const updated = await projectService.updateProject(id, updates);
      setProjects((prev) =>
        prev.map((p) => (p.id === id ? { ...p, ...updated } : p))
      );
      return updated;
    } catch (err) {
      const message = normalizeErrorMessage(err, "Failed to update project.");
      setError(message);
      throw new Error(message);
    }
  }, []);

  const removeProject = useCallback(async (id) => {
    setError(null);
    try {
      await projectService.deleteProject(id);
      setProjects((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      const message = normalizeErrorMessage(err, "Failed to delete project.");
      setError(message);
      throw new Error(message);
    }
  }, []);

  const addTask = useCallback(async (data) => {
    setError(null);
    try {
      const created = await taskService.createTask(data);
      if (created) {
        setTasks((prev) => [created, ...prev]);
      }
      return created;
    } catch (err) {
      const message = normalizeErrorMessage(err, "Failed to create task.");
      setError(message);
      throw new Error(message);
    }
  }, []);

  const editTask = useCallback(async (id, updates) => {
    setError(null);
    try {
      const updated = await taskService.updateTask(id, updates);
      setTasks((prev) =>
        prev.map((t) => (t.id === id ? { ...t, ...updated } : t))
      );
      return updated;
    } catch (err) {
      const message = normalizeErrorMessage(err, "Failed to update task.");
      setError(message);
      throw new Error(message);
    }
  }, []);

  const changeTaskStatus = useCallback(async (id, status) => {
    setError(null);
    try {
      const updated = await taskService.updateTaskStatus(id, status);
      setTasks((prev) =>
        prev.map((t) =>
          t.id === id
            ? { ...t, ...updated, status: updated?.status ?? status }
            : t
        )
      );
      return updated;
    } catch (err) {
      const message = normalizeErrorMessage(
        err,
        "Failed to update task status."
      );
      setError(message);
      throw new Error(message);
    }
  }, []);

  const removeTask = useCallback(async (id) => {
    setError(null);
    try {
      await taskService.deleteTask(id);
      setTasks((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      const message = normalizeErrorMessage(err, "Failed to delete task.");
      setError(message);
      throw new Error(message);
    }
  }, []);

  const addTeamMember = useCallback(async (memberData) => {
    const newMember = {
      id: Date.now(),
      name: memberData.name.trim(),
      email: memberData.email.trim(),
      role: memberData.role?.trim() || "Member",
      department: memberData.department?.trim() || "General",
      status: memberData.status === "On Leave" ? "On Leave" : "Active",
      activeTasks: Number(memberData.activeTasks ?? 0),
    };
    setRawTeamMembers((prev) => [...prev, newMember]);
    return newMember;
  }, []);

  const toggleTeamMemberStatus = useCallback(async (id) => {
    setRawTeamMembers((prev) =>
      prev.map((member) => {
        if (member.id !== id) return member;
        return {
          ...member,
          status: member.status === "Active" ? "On Leave" : "Active",
        };
      })
    );
  }, []);

  const removeTeamMember = useCallback(async (id) => {
    setRawTeamMembers((prev) => prev.filter((member) => member.id !== id));
  }, []);

  const updateWorkspaceSettings = useCallback(async (nextSettings) => {
    setWorkspaceSettings((prev) => ({
      ...DEFAULT_WORKSPACE_SETTINGS,
      ...prev,
      ...(nextSettings || {}),
    }));
  }, []);

  const resetWorkspaceSettings = useCallback(async () => {
    setWorkspaceSettings(DEFAULT_WORKSPACE_SETTINGS);
    try {
      localStorage.removeItem(SETTINGS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const addEvent = useCallback((eventItem) => {
    setEvents((prev) => [...prev, { id: Date.now(), ...eventItem }]);
  }, []);

  const deleteEvent = useCallback((id) => {
    setEvents((prev) => prev.filter((ev) => ev.id !== id));
  }, []);

  const value = useMemo(
    () => ({
      projects,
      tasks,
      teamMembers,
      workspaceSettings,
      events,
      searchQuery,
      setSearchQuery,
      loading,
      error,
      refreshAll,
      clearError,
      addProject,
      editProject,
      removeProject,
      addTask,
      editTask,
      changeTaskStatus,
      removeTask,
      addTeamMember,
      toggleTeamMemberStatus,
      removeTeamMember,
      updateWorkspaceSettings,
      resetWorkspaceSettings,
      addEvent,
      deleteEvent,
    }),
    [
      projects,
      tasks,
      teamMembers,
      workspaceSettings,
      events,
      searchQuery,
      loading,
      error,
      refreshAll,
      clearError,
      addProject,
      editProject,
      removeProject,
      addTask,
      editTask,
      changeTaskStatus,
      removeTask,
      addTeamMember,
      toggleTeamMemberStatus,
      removeTeamMember,
      updateWorkspaceSettings,
      resetWorkspaceSettings,
      addEvent,
      deleteEvent,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}

export default AppContext;