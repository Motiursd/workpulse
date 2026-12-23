import {
  apiRequest,
  ApiConnectionError,
  clearAuthSession as clearTokenSession,
  getAuthToken,
  getRefreshToken,
  setAuthToken,
  setRefreshToken,
} from './api.js';

const SESSION_KEY = 'workpulse_session';

export {
  apiRequest,
  ApiConnectionError,
  setAuthToken,
  getAuthToken,
  setRefreshToken,
  getRefreshToken,
};

export class ApiError extends Error {
  constructor(message, status = 500, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export function mockDelay(ms = 200) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readStorage(key) {
  try {
    return localStorage.getItem(key) || sessionStorage.getItem(key) || null;
  } catch {
    return null;
  }
}

export function getToken() {
  return getAuthToken();
}

export function setToken(token) {
  setAuthToken(token || null);
}

export function getSessionUser() {
  try {
    const raw = readStorage(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setSessionUser(user) {
  try {
    if (user) {
      localStorage.setItem(SESSION_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearAuthSession() {
  clearTokenSession();
  setSessionUser(null);
}

function buildQuery(params = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.set(key, String(value));
    }
  });
  const query = searchParams.toString();
  return query ? `?${query}` : '';
}

async function requestWithApiError(endpoint, options = {}) {
  try {
    return await apiRequest(endpoint, options);
  } catch (err) {
    if (err?.status) {
      throw new ApiError(err.message, err.status, err.data ?? err.payload ?? null);
    }
    throw err;
  }
}

export const api = {
  get: (endpoint, params, options = {}) =>
    requestWithApiError(`${endpoint}${buildQuery(params)}`, {
      ...options,
      method: 'GET',
    }),
  post: (endpoint, body, options = {}) =>
    requestWithApiError(endpoint, {
      ...options,
      method: 'POST',
      body:
        body === undefined || typeof body === 'string' || body instanceof FormData
          ? body
          : JSON.stringify(body),
    }),
  put: (endpoint, body, options = {}) =>
    requestWithApiError(endpoint, {
      ...options,
      method: 'PUT',
      body:
        body === undefined || typeof body === 'string' || body instanceof FormData
          ? body
          : JSON.stringify(body),
    }),
  patch: (endpoint, body, options = {}) =>
    requestWithApiError(endpoint, {
      ...options,
      method: 'PATCH',
      body:
        body === undefined || typeof body === 'string' || body instanceof FormData
          ? body
          : JSON.stringify(body),
    }),
  delete: (endpoint, options = {}) =>
    requestWithApiError(endpoint, { ...options, method: 'DELETE' }),
};

function persistAuthPayload(payload) {
  const data = payload?.data ?? payload;
  const user = data?.user ?? null;
  const token = data?.accessToken || data?.token || null;
  const refreshToken = data?.refreshToken || null;

  if (token) setToken(token);
  if (refreshToken) setRefreshToken(refreshToken);
  if (user) setSessionUser(user);
  return { user, token, refreshToken, raw: data };
}

export const authAPI = {
  sendOtp: (email, purpose = 'register') =>
    api.post('/auth/send-otp', { email, purpose }),
  verifyOtp: async (email, code) => {
    const res = await api.post('/auth/verify-otp', { email, code });
    persistAuthPayload(res);
    return res;
  },
  register: async (payload) => {
    const res = await api.post('/auth/register', payload);
    persistAuthPayload(res);
    return res;
  },
  login: async (credentials) => {
    const res = await api.post('/auth/login', credentials);
    persistAuthPayload(res);
    return res;
  },
  googleSignIn: async (credentialOrToken) => {
    const res = await api.post('/auth/google', { credential: credentialOrToken });
    persistAuthPayload(res);
    return res;
  },
  logout: async () => {
    const refreshToken = getRefreshToken();
    try {
      await api.post('/auth/logout', refreshToken ? { refreshToken } : {});
    } finally {
      clearAuthSession();
    }
  },
  me: () => api.get('/auth/me'),
};

export const projectsAPI = {
  getAll: (params = {}) => api.get('/projects', params),
  getById: (id) => api.get(`/projects/${id}`),
  create: (data) => api.post('/projects', data),
  update: (id, data) => api.patch(`/projects/${id}`, data),
  remove: (id) => api.delete(`/projects/${id}`),
};

export const apiClient = {
  getAuthToken,
  setAuthToken,
  getRefreshToken,
  setRefreshToken,
  clearAuthSession,
  apiRequest,
  get: api.get,
  post: api.post,
  put: api.put,
  patch: api.patch,
  delete: api.delete,
  mockDelay,
  ApiConnectionError,
  ApiError,
};

export default api;
