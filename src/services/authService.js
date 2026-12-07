import { apiRequest, mockDelay, setAuthToken } from './apiClient';
const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';

const USER_KEY = 'workpulse_current_user';

function saveSession(user, token = 'mock-jwt-token') {
  setAuthToken(token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  return { user, token };
}

export const authService = {
  async login({ email, password }) {
    if (!email || !password) {
      throw new Error('Email and password are required');
    }

    if (USE_MOCK) {
      await mockDelay();
      const namePart = email.split('@')[0] || 'User';
      const user = {
        id: 'user-1',
        name: namePart.charAt(0).toUpperCase() + namePart.slice(1),
        email,
        role: 'admin',
      };
      return saveSession(user, `mock-token-${Date.now()}`);
    }

    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });

    if (data?.token) setAuthToken(data.token);
    if (data?.user) localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    return data;
  },

  async register({ name, email, password, role = 'member' }) {
    if (!name || !email || !password) {
      throw new Error('Name, email, and password are required');
    }

    if (USE_MOCK) {
      await mockDelay();
      const user = {
        id: `user-${Date.now()}`,
        name,
        email,
        role,
      };
      return saveSession(user, `mock-token-${Date.now()}`);
    }

    const data = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, role }),
    });

    if (data?.token) setAuthToken(data.token);
    if (data?.user) localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    return data;
  },

  async logout() {
    if (!USE_MOCK) {
      try {
        await apiRequest('/auth/logout', { method: 'POST' });
      } catch {
        // Ignore server logout error and clear local session anyway
      }
    }
    setAuthToken(null);
    localStorage.removeItem(USER_KEY);
  },

  getCurrentUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
};