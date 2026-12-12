const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

const STORAGE_USERS_KEY = 'workpulse_users';
const STORAGE_SESSION_KEY = 'workpulse_session';
const TOKEN_KEY = 'workpulse_token';
const REFRESH_TOKEN_KEY = 'workpulse_refresh_token';

const getAuthToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export const setAuthToken = (token) => {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors
  }
};

const getRefreshToken = () => {
  try {
    return localStorage.getItem(REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
};

export const setRefreshToken = (token) => {
  try {
    if (token) {
      localStorage.setItem(REFRESH_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(REFRESH_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors
  }
};

function getStoredUsers() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_USERS_KEY)) || [];
  } catch {
    return [];
  }
}

function getStoredSession() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_SESSION_KEY)) || null;
  } catch {
    return null;
  }
}

function saveStoredSession(sessionUser) {
  try {
    if (sessionUser) {
      localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(sessionUser));
    } else {
      localStorage.removeItem(STORAGE_SESSION_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

async function refreshAccessToken() {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;

  try {
    const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });

    if (!response.ok) return null;
    const data = await response.json().catch(() => null);
    const nextToken = data?.accessToken || data?.token || null;
    if (nextToken) {
      setAuthToken(nextToken);
    }
    return nextToken;
  } catch {
    return null;
  }
}

async function request(
  endpoint,
  { method = 'GET', body = null, headers = {}, _retried = false } = {}
) {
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

    if (response.status === 401 && !_retried && endpoint !== '/auth/refresh') {
      const nextToken = await refreshAccessToken();
      if (nextToken) {
        return request(endpoint, { method, body, headers, _retried: true });
      }
    }

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      return {
        success: false,
        status: response.status,
        message: data?.error || data?.message || `Request failed with status ${response.status}`,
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
  async register({ name, email, password, role = 'Member' }) {
    const res = await request('/auth/register', {
      method: 'POST',
      body: { name, email, password, role },
    });

    if (res.success) {
      const user = res.data?.user ?? res.data ?? null;
      const accessToken = res.data?.accessToken || res.data?.token;
      if (accessToken) setAuthToken(accessToken);
      if (res.data?.refreshToken) setRefreshToken(res.data.refreshToken);
      if (user) saveStoredSession(user);
      return { success: true, user, data: res.data };
    }

    if (res.status === 0) {
      const cleanEmail = String(email || '').trim().toLowerCase();
      const users = getStoredUsers();

      if (users.some((u) => u.email === cleanEmail)) {
        return {
          success: false,
          message: 'An account with this email already exists.',
        };
      }

      const newUser = {
        id: Date.now(),
        name: String(name || '').trim() || cleanEmail.split('@')[0],
        email: cleanEmail,
        password,
        role,
      };

      try {
        localStorage.setItem(STORAGE_USERS_KEY, JSON.stringify([...users, newUser]));
      } catch {
        // Ignore storage errors
      }

      const sessionUser = {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
      };
      saveStoredSession(sessionUser);

      return { success: true, user: sessionUser };
    }

    return res;
  },

  async login({ email, password }) {
    const res = await request('/auth/login', {
      method: 'POST',
      body: { email, password },
    });

    if (res.success) {
      const user = res.data?.user ?? res.data ?? null;
      const accessToken = res.data?.accessToken || res.data?.token;
      if (accessToken) setAuthToken(accessToken);
      if (res.data?.refreshToken) setRefreshToken(res.data.refreshToken);
      if (user) saveStoredSession(user);
      return { success: true, user, data: res.data };
    }

    if (res.status === 0) {
      const cleanEmail = String(email || '').trim().toLowerCase();
      const users = getStoredUsers();
      const matched = users.find(
        (u) => u.email === cleanEmail && u.password === password
      );

      if (!matched) {
        return { success: false, message: 'Invalid email or password.' };
      }

      const sessionUser = {
        id: matched.id,
        name: matched.name,
        email: matched.email,
        role: matched.role,
      };
      saveStoredSession(sessionUser);

      return { success: true, user: sessionUser };
    }

    return res;
  },

  async logout() {
    const currentUser = getStoredSession();
    const refreshToken = getRefreshToken();
    const res = await request('/auth/logout', {
      method: 'POST',
      body: {
        email: currentUser?.email || '',
        refreshToken: refreshToken || '',
      },
    });
    saveStoredSession(null);
    setAuthToken(null);
    setRefreshToken(null);
    return res;
  },

  getCurrentUser() {
    return getStoredSession();
  },

  getMe: () => request('/auth/me'),
};

export const projectsAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/projects${query ? `?${query}` : ''}`);
  },
};