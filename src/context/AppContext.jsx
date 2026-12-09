import React, { createContext, useContext, useState, useEffect } from 'react';

const AppContext = createContext(null);

const initialProjects = [
  { id: 1, name: 'Website Development', category: 'Web Development', progress: 75, status: 'In Progress' },
  { id: 2, name: 'Mobile App Design', category: 'UI/UX Design', progress: 45, status: 'In Progress' },
  { id: 3, name: 'Database Management', category: 'Backend & DB', progress: 90, status: 'Completed' },
];

const initialTasks = [
  { id: 1, title: 'Setup Dashboard Layout', projectId: 1, assignee: 'Motiur', status: 'Done' },
  { id: 2, title: 'Implement Login & Registration', projectId: 1, assignee: 'Abrar', status: 'Done' },
];

const initialTeam = [
  { id: 1, name: 'Motiur', role: 'Full-Stack & Architecture' },
  { id: 2, name: 'Abrar', role: 'Frontend & Auth' },
  { id: 3, name: 'Estiak', role: 'Team Member' },
  { id: 4, name: 'Faisal', role: 'Team Member' },
];

const initialEvents = [
  {
    id: 1,
    title: 'UI & Layout Architecture Review',
    project: 'Website Development',
    owner: 'Motiur',
    date: '2026-12-08',
    type: 'Milestone',
  },
  {
    id: 2,
    title: 'Sprint 2 Task & Status Workflow Demo',
    project: 'WorkPulse Core Platform',
    owner: 'Estiak',
    date: '2026-12-10',
    type: 'Sprint',
  },
];

const defaultSettings = {
  workspaceName: 'WorkPulse Workspace',
  workspaceId: 'workpulse-core',
  defaultPriority: 'Medium',
  notifyStatusChange: true,
  sendReminders: true,
  compactSpacing: false,
};

const loadFromStorage = (key, fallback) => {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : fallback;
  } catch {
    return fallback;
  }
};

export function AppProvider({ children }) {
  const [projects, setProjects] = useState(() => loadFromStorage('workpulse_projects', initialProjects));
  const [tasks, setTasks] = useState(() => loadFromStorage('workpulse_tasks', initialTasks));
  const [team, setTeam] = useState(() => loadFromStorage('workpulse_team', initialTeam));
  const [events, setEvents] = useState(() => loadFromStorage('workpulse_events', initialEvents));
  const [settings, setSettings] = useState(() => loadFromStorage('workpulse_settings', defaultSettings));
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem('workpulse_projects', JSON.stringify(projects));
    } catch {
      // ignore storage errors
    }
  }, [projects]);

  useEffect(() => {
    try {
      localStorage.setItem('workpulse_tasks', JSON.stringify(tasks));
    } catch {
      // ignore storage errors
    }
  }, [tasks]);

  useEffect(() => {
    try {
      localStorage.setItem('workpulse_team', JSON.stringify(team));
    } catch {
      // ignore storage errors
    }
  }, [team]);

  useEffect(() => {
    try {
      localStorage.setItem('workpulse_events', JSON.stringify(events));
    } catch {
      // ignore storage errors
    }
  }, [events]);

  useEffect(() => {
    try {
      localStorage.setItem('workpulse_settings', JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
  }, [settings]);

  const addProject = (project) => {
    setProjects((prev) => [...prev, { id: Date.now(), progress: 0, status: 'In Progress', ...project }]);
  };

  const updateProject = (id, updatedFields) => {
    setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, ...updatedFields } : p)));
  };

  const deleteProject = (id) => {
    setProjects((prev) => prev.filter((p) => p.id !== id));
  };

  const addTask = (task) => {
    setTasks((prev) => [...prev, { id: Date.now(), status: 'Todo', ...task }]);
  };

  const toggleTaskStatus = (id) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === id ? { ...t, status: t.status === 'Done' ? 'In Progress' : 'Done' } : t
      )
    );
  };

  const deleteTask = (id) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  };

  const addMember = (member) => {
    setTeam((prev) => [...prev, { id: Date.now(), status: 'Active', ...member }]);
  };

  const removeMember = (id) => {
    setTeam((prev) => prev.filter((m) => m.id !== id));
  };

  const addEvent = (eventItem) => {
    setEvents((prev) => [...prev, { id: Date.now(), ...eventItem }]);
  };

  const deleteEvent = (id) => {
    setEvents((prev) => prev.filter((ev) => ev.id !== id));
  };

  const saveSettings = (newSettings) => {
    setSettings((prev) => ({ ...prev, ...newSettings }));
  };

  const resetSettings = () => {
    setSettings(defaultSettings);
  };

  return (
    <AppContext.Provider
      value={{
        projects,
        tasks,
        team,
        events,
        settings,
        searchQuery,
        setSearchQuery,
        addProject,
        updateProject,
        deleteProject,
        addTask,
        toggleTaskStatus,
        deleteTask,
        addMember,
        removeMember,
        addEvent,
        deleteEvent,
        saveSettings,
        resetSettings,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside an AppProvider');
  }
  return ctx;
}

export default AppContext;