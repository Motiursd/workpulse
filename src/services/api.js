const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

const getAuthToken = () => {
  return localStorage.getItem('workpulse_token');
};

export const setAuthToken = (token) => {
  if (token) {
    localStorage.setItem('workpulse_token', token);
  } else {
    localStorage.removeItem('workpulse_token');
  }
};

async function request(endpoint, { method = 'GET', body = null, headers = {} } = {}) {
  const token = getAuthToken();

  const config = {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  };

  if (body !== null && method !== 'GET') {
    config.body = JSON.stringify(body);
  }

  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, config);
    const data = await response.json().catch(() => null);

    if (!response.ok) {
      return {
        success: false,
        status: response.status,
        message: data?.message || `Request failed with status ${response.status}`,
        data: null,
      };
    }

    return {
      success: true,
      status: response.status,
      message: data?.message || 'Success',
      data: data?.data ?? data,
    };
  } catch (error) {
    return {
      success: false,
      status: 0,
      message: 'Backend server unreachable. Using local/mock state if available.',
      data: null,
      error: error.message,
    };
  }
}

export const authAPI = {
  login: (credentials) =>
    request('/auth/login', { method: 'POST', body: credentials }),
  register: (userData) =>
    request('/auth/register', { method: 'POST', body: userData }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  getMe: () => request('/auth/me'),
};

export const projectsAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/projects${query ? `?${query}` : ''}`);
  },
  getById: (id) => request(`/projects/${id}`),
  create: (projectData) =>
    request('/projects', { method: 'POST', body: projectData }),
  update: (id, projectData) =>
    request(`/projects/${id}`, { method: 'PUT', body: projectData }),
  remove: (id) => request(`/projects/${id}`, { method: 'DELETE' }),
};

export const tasksAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/tasks${query ? `?${query}` : ''}`);
  },
  getById: (id) => request(`/tasks/${id}`),
  create: (taskData) => request('/tasks', { method: 'POST', body: taskData }),
  update: (id, taskData) =>
    request(`/tasks/${id}`, { method: 'PUT', body: taskData }),
  remove: (id) => request(`/tasks/${id}`, { method: 'DELETE' }),
};

export const teamAPI = {
  getAll: () => request('/team'),
  add: (memberData) => request('/team', { method: 'POST', body: memberData }),
  update: (id, memberData) =>
    request(`/team/${id}`, { method: 'PUT', body: memberData }),
  remove: (id) => request(`/team/${id}`, { method: 'DELETE' }),
};

export const aiAPI = {
  suggestSubtasks: (payload) =>
    request('/ai/suggest-subtasks', { method: 'POST', body: payload }),
  generateSprintSummary: (payload) =>
    request('/ai/sprint-summary', { method: 'POST', body: payload }),
};

export default {
  auth: authAPI,
  projects: projectsAPI,
  tasks: tasksAPI,
  team: teamAPI,
  ai: aiAPI,
  setAuthToken,
};