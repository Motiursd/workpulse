import { apiRequest, mockDelay } from './apiClient';

const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';
const STORAGE_KEY = 'workpulse_projects_v1';

const DEFAULT_PROJECTS = [
  {
    id: 'proj-1',
    name: 'WorkPulse Core Platform',
    category: 'Full-Stack Web',
    lead: 'Motiur Rahman',
    description: 'Team collaboration, project tracking, and sprint management.',
    status: 'Active',
    progress: 65,
    updatedAt: new Date().toISOString(),
  },
];

function readMockProjects() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_PROJECTS));
      return [...DEFAULT_PROJECTS];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [...DEFAULT_PROJECTS];
    }
    // Ensure legacy cached projects have category & lead populated
    return parsed.map((proj) => ({
      category: 'Full-Stack Web',
      lead: 'Motiur Rahman',
      ...proj,
    }));
  } catch {
    return [...DEFAULT_PROJECTS];
  }
}

function writeMockProjects(projects) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
}

export const projectService = {
  async getProjects() {
    if (USE_MOCK) {
      await mockDelay();
      return readMockProjects();
    }
    return apiRequest('/projects');
  },

  async createProject(projectData) {
    if (USE_MOCK) {
      await mockDelay();
      const projects = readMockProjects();
      const newProject = {
        id: `proj-${Date.now()}`,
        category: 'Full-Stack Web',
        lead: 'Motiur Rahman',
        status: 'Active',
        progress: 0,
        ...projectData,
        updatedAt: new Date().toISOString(),
      };
      const updated = [newProject, ...projects];
      writeMockProjects(updated);
      return newProject;
    }

    return apiRequest('/projects', {
      method: 'POST',
      body: JSON.stringify(projectData),
    });
  },

  async updateProject(projectId, updates) {
    if (USE_MOCK) {
      await mockDelay();
      const projects = readMockProjects();
      let updatedItem = null;
      const updated = projects.map((item) => {
        if (item.id === projectId) {
          updatedItem = {
            ...item,
            ...updates,
            updatedAt: new Date().toISOString(),
          };
          return updatedItem;
        }
        return item;
      });
      if (!updatedItem) throw new Error('Project not found');
      writeMockProjects(updated);
      return updatedItem;
    }

    return apiRequest(`/projects/${projectId}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
  },

  async deleteProject(projectId) {
    if (USE_MOCK) {
      await mockDelay();
      const projects = readMockProjects();
      const filtered = projects.filter((item) => item.id !== projectId);
      writeMockProjects(filtered);
      return { success: true, id: projectId };
    }

    return apiRequest(`/projects/${projectId}`, {
      method: 'DELETE',
    });
  },
};