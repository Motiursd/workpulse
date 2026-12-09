import { apiRequest, mockDelay, setAuthToken } from './apiClient';

const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';

const USER_KEY = 'workpulse_current_user';
const TOKEN_KEY = 'workpulse_auth_token';
const USERS_DIRECTORY_KEY = 'workpulse_users_directory_v1';

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function loadRegisteredUsers() {
  const list = readJson(USERS_DIRECTORY_KEY, []);
  return Array.isArray(list) ? list : [];
}

function saveRegisteredUsers(users) {
  try {
    localStorage.setItem(USERS_DIRECTORY_KEY, JSON.stringify(users));
  } catch {
    // Ignore storage quota or private mode errors
  }
}

function persistSession(user, token) {
  const safeToken = token || `mock-token-${Date.now()}`;
  setAuthToken(safeToken);
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    localStorage.setItem(TOKEN_KEY, safeToken);
  } catch {
    // Ignore storage errors
  }
  return { user, token: safeToken };
}

function formatNameFromEmail(email) {
  const rawName = String(email || '').split('@')[0] || 'WorkPulse Member';
  const cleaned = rawName
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();
  return cleaned || 'WorkPulse Member';
}

export const authService = {
  async login({ email, password }) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const rawPassword = String(password || '');

    if (!normalizedEmail || !rawPassword) {
      throw new Error('Email and password are required');
    }

    if (USE_MOCK) {
      await mockDelay();
      const users = loadRegisteredUsers();
      const existingUser = users.find(
        (u) => String(u.email || '').toLowerCase() === normalizedEmail
      );

      const user = existingUser
        ? {
            id: existingUser.id,
            name: existingUser.name,
            email: existingUser.email,
            role: existingUser.role || 'member',
          }
        : {
            id: 'user-1',
            name: formatNameFromEmail(normalizedEmail),
            email: normalizedEmail,
            role: 'admin',
          };

      return persistSession(user, `mock-token-${Date.now()}`);
    }

    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: normalizedEmail, password: rawPassword }),
    });

    const resolvedUser = data?.user || null;
    const resolvedToken = data?.token || null;

    if (resolvedToken) {
      setAuthToken(resolvedToken);
      try {
        localStorage.setItem(TOKEN_KEY, resolvedToken);
      } catch {
        // Ignore storage errors
      }
    }

    if (resolvedUser) {
      try {
        localStorage.setItem(USER_KEY, JSON.stringify(resolvedUser));
      } catch {
        // Ignore storage errors
      }
    }

    return data;
  },

  async register({ name, email, password, role = 'member' }) {
    const cleanName = String(name || '').trim();
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const rawPassword = String(password || '');
    const cleanRole = String(role || 'member').trim() || 'member';

    if (!cleanName || !normalizedEmail || !rawPassword) {
      throw new Error('Name, email, and password are required');
    }

    if (USE_MOCK) {
      await mockDelay();
      const users = loadRegisteredUsers();
      const alreadyExists = users.some(
        (u) => String(u.email || '').toLowerCase() === normalizedEmail
      );

      if (alreadyExists) {
        throw new Error('An account with this email already exists. Please sign in.');
      }

      const newUser = {
        id: `user-${Date.now()}`,
        name: cleanName,
        email: normalizedEmail,
        role: cleanRole,
      };

      saveRegisteredUsers([newUser, ...users]);
      return persistSession(newUser, `mock-token-${Date.now()}`);
    }

    const data = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: cleanName,
        email: normalizedEmail,
        password: rawPassword,
        role: cleanRole,
      }),
    });

    const resolvedUser = data?.user || null;
    const resolvedToken = data?.token || null;

    if (resolvedToken) {
      setAuthToken(resolvedToken);
      try {
        localStorage.setItem(TOKEN_KEY, resolvedToken);
      } catch {
        // Ignore storage errors
      }
    }

    if (resolvedUser) {
      try {
        localStorage.setItem(USER_KEY, JSON.stringify(resolvedUser));
      } catch {
        // Ignore storage errors
      }
    }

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
    try {
      localStorage.removeItem(USER_KEY);
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      // Ignore storage errors
    }
  },

  getCurrentUser() {
    const user = readJson(USER_KEY, null);
    if (!user) return null;

    try {
      const savedToken = localStorage.getItem(TOKEN_KEY);
      if (savedToken) {
        setAuthToken(savedToken);
      }
    } catch {
      // Ignore storage errors
    }

    return user;
  },

  getToken() {
    try {
      return localStorage.getItem(TOKEN_KEY) || null;
    } catch {
      return null;
    }
  },
};