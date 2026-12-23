import { apiRequest } from './apiClient';

const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';

export const projectService = {
  async getProjects() {
    if (USE_MOCK) {
      return [];
    }
    return apiRequest('/projects');
  },

  async createProject(projectData) {
    if (USE_MOCK) {
      throw new Error('Mock mode is disabled for project mutations.');
    }
    return apiRequest('/projects', {
      method: 'POST',
      body: JSON.stringify(projectData),
    });
  },

  async updateProject(projectId, updates) {
    if (USE_MOCK) {
      throw new Error('Mock mode is disabled for project mutations.');
    }
    return apiRequest(`/projects/${encodeURIComponent(String(projectId))}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
  },

  async deleteProject(projectId) {
    if (USE_MOCK) {
      throw new Error('Mock mode is disabled for project mutations.');
    }
    return apiRequest(`/projects/${encodeURIComponent(String(projectId))}`, {
      method: 'DELETE',
    });
  },
};
