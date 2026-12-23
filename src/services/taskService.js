import { apiRequest } from './apiClient';

const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';

function buildTaskQuery(filters = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters || {})) {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  }
  const query = params.toString();
  return query ? `?${query}` : '';
}

export const taskService = {
  async getTasks(filters = {}) {
    if (USE_MOCK) {
      return [];
    }
    const qs = buildTaskQuery(filters);
    return apiRequest(`/tasks${qs}`);
  },

  async createTask(taskData) {
    if (USE_MOCK) {
      throw new Error('Mock mode is disabled for task mutations.');
    }
    return apiRequest('/tasks', {
      method: 'POST',
      body: JSON.stringify(taskData),
    });
  },

  async updateTask(taskId, updates) {
    if (USE_MOCK) {
      throw new Error('Mock mode is disabled for task mutations.');
    }
    return apiRequest(`/tasks/${encodeURIComponent(String(taskId))}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
  },

  async updateTaskStatus(taskId, status) {
    if (USE_MOCK) {
      throw new Error('Mock mode is disabled for task mutations.');
    }
    return apiRequest(`/tasks/${encodeURIComponent(String(taskId))}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  async deleteTask(taskId) {
    if (USE_MOCK) {
      throw new Error('Mock mode is disabled for task mutations.');
    }
    return apiRequest(`/tasks/${encodeURIComponent(String(taskId))}`, {
      method: 'DELETE',
    });
  },
};
