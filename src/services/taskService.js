import { apiRequest, mockDelay } from './apiClient';

const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';
const STORAGE_KEY = 'workpulse_tasks_v1';

const DEFAULT_TASKS = [
  {
    id: 'task-1',
    projectId: 'proj-1',
    project: 'WorkPulse Core Platform',
    title: 'Design responsive sidebar & top navbar',
    status: 'Completed',
    priority: 'High',
    assignee: 'Motiur Rahman',
    dueDate: '2026-12-08',
  },
  {
    id: 'task-2',
    projectId: 'proj-1',
    project: 'WorkPulse Core Platform',
    title: 'Implement project CRUD & filter state',
    status: 'In Progress',
    priority: 'High',
    assignee: 'Motiur Rahman',
    dueDate: '2026-12-11',
  },
  {
    id: 'task-3',
    projectId: 'proj-1',
    project: 'WorkPulse Core Platform',
    title: 'Create wireframes for mobile task cards',
    status: 'Todo',
    priority: 'Medium',
    assignee: 'Estiak Ahmed',
    dueDate: '2026-12-14',
  },
  {
    id: 'task-4',
    projectId: 'proj-1',
    project: 'WorkPulse Core Platform',
    title: 'Define schema for projects and tasks',
    status: 'Completed',
    priority: 'Low',
    assignee: 'Motiur Rahman',
    dueDate: '2026-12-07',
  },
];

function readMockTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_TASKS));
      return [...DEFAULT_TASKS];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [...DEFAULT_TASKS];
    }
    return parsed.map((task) => ({
      projectId: 'proj-1',
      project: 'WorkPulse Core Platform',
      dueDate: '2026-12-12',
      ...task,
    }));
  } catch {
    return [...DEFAULT_TASKS];
  }
}

function writeMockTasks(tasks) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

export const taskService = {
  async getTasks(filters = {}) {
    if (USE_MOCK) {
      await mockDelay();
      let tasks = readMockTasks();
      if (filters.projectId) {
        tasks = tasks.filter((t) => t.projectId === filters.projectId);
      }
      if (filters.status) {
        tasks = tasks.filter((t) => t.status === filters.status);
      }
      return tasks;
    }

    const params = new URLSearchParams(filters).toString();
    return apiRequest(`/tasks${params ? `?${params}` : ''}`);
  },

  async createTask(taskData) {
    if (USE_MOCK) {
      await mockDelay();
      const tasks = readMockTasks();
      const newTask = {
        id: `task-${Date.now()}`,
        projectId: 'proj-1',
        project: 'WorkPulse Core Platform',
        status: 'Todo',
        priority: 'Medium',
        assignee: 'Motiur Rahman',
        dueDate: new Date().toISOString().split('T')[0],
        ...taskData,
      };
      const updated = [newTask, ...tasks];
      writeMockTasks(updated);
      return newTask;
    }

    return apiRequest('/tasks', {
      method: 'POST',
      body: JSON.stringify(taskData),
    });
  },

  async updateTask(taskId, updates) {
    if (USE_MOCK) {
      await mockDelay();
      const tasks = readMockTasks();
      let updatedTask = null;
      const updated = tasks.map((item) => {
        if (item.id === taskId) {
          updatedTask = { ...item, ...updates };
          return updatedTask;
        }
        return item;
      });
      if (!updatedTask) throw new Error('Task not found');
      writeMockTasks(updated);
      return updatedTask;
    }

    return apiRequest(`/tasks/${taskId}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
  },

  async updateTaskStatus(taskId, status) {
    if (USE_MOCK) {
      return this.updateTask(taskId, { status });
    }

    return apiRequest(`/tasks/${taskId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  async deleteTask(taskId) {
    if (USE_MOCK) {
      await mockDelay();
      const tasks = readMockTasks();
      const filtered = tasks.filter((item) => item.id !== taskId);
      writeMockTasks(filtered);
      return { success: true, id: taskId };
    }

    return apiRequest(`/tasks/${taskId}`, {
      method: 'DELETE',
    });
  },
};