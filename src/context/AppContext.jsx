import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { projectService } from '../services/projectService';
import { taskService } from '../services/taskService';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [projList, taskList] = await Promise.all([
        projectService.getProjects(),
        taskService.getTasks(),
      ]);
      setProjects(projList);
      setTasks(taskList);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  async function addProject(data) {
    setError(null);
    const created = await projectService.createProject(data);
    setProjects((prev) => [created, ...prev]);
    return created;
  }

  async function editProject(id, updates) {
    setError(null);
    const updated = await projectService.updateProject(id, updates);
    setProjects((prev) => prev.map((p) => (p.id === id ? updated : p)));
    return updated;
  }

  async function removeProject(id) {
    setError(null);
    await projectService.deleteProject(id);
    setProjects((prev) => prev.filter((p) => p.id !== id));
  }

  async function addTask(data) {
    setError(null);
    const created = await taskService.createTask(data);
    setTasks((prev) => [created, ...prev]);
    return created;
  }

  async function editTask(id, updates) {
    setError(null);
    const updated = await taskService.updateTask(id, updates);
    setTasks((prev) => prev.map((t) => (t.id === id ? updated : t)));
    return updated;
  }

  async function changeTaskStatus(id, status) {
    setError(null);
    const updated = await taskService.updateTaskStatus(id, status);
    setTasks((prev) => prev.map((t) => (t.id === id ? updated : t)));
    return updated;
  }

  async function removeTask(id) {
    setError(null);
    await taskService.deleteTask(id);
    setTasks((prev) => prev.filter((t) => t.id !== id));
  }

  return (
    <AppContext.Provider
      value={{
        projects,
        tasks,
        loading,
        error,
        refreshAll,
        addProject,
        editProject,
        removeProject,
        addTask,
        editTask,
        changeTaskStatus,
        removeTask,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}