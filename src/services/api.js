const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL || 'http://localhost:5000/api'
).replace(/\/+$/, '');

const TOKEN_KEY = 'workpulse_token';
const LEGACY_TOKEN_KEY = 'workpulse_auth_token';
const REFRESH_TOKEN_KEY = 'workpulse_refresh_token';
const SESSION_KEY = 'workpulse_session';

const AUTH_NO_REFRESH_PATHS = new Set([
  '/auth/login',
  '/auth/register',
  '/auth/google',
  '/auth/refresh',
  '/auth/send-otp',
  '/auth/verify-otp',
]);

export class ApiError extends Error {
  constructor(message, status = 500, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

function readStorage(key) {
  try {
    return localStorage.getItem(key) || sessionStorage.getItem(key) || null;
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    if (value) {
      localStorage.setItem(key, value);
    } else {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getToken() {
  return readStorage(TOKEN_KEY) || readStorage(LEGACY_TOKEN_KEY);
}

export function setToken(token) {
  writeStorage(TOKEN_KEY, token || null);
  writeStorage(LEGACY_TOKEN_KEY, token || null);
}

export function getRefreshToken() {
  return readStorage(REFRESH_TOKEN_KEY);
}

export function setRefreshToken(refreshToken) {
  writeStorage(REFRESH_TOKEN_KEY, refreshToken || null);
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
  setToken(null);
  setRefreshToken(null);
  setSessionUser(null);
}

let refreshPromise = null;

async function refreshTokenOnce() {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const refreshToken = getRefreshToken();
    if (!refreshToken) return null;

    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      if (!res.ok) return null;

      const payload = await res.json().catch(() => null);
      const data = payload?.data ?? payload;
      const nextToken = data?.accessToken || data?.token || null;

      if (nextToken) {
        setToken(nextToken);
      }
      return nextToken;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function apiRequest(endpoint, options = {}) {
  const normalizedEndpoint = endpoint.startsWith('/')
    ? endpoint
    : `/${endpoint}`;
  const method = String(options.method || 'GET').toUpperCase();
  const isRetried = Boolean(options._retried);
  const token = getToken();

  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const { _retried, ...fetchOptions } = options;
  const config = {
    ...fetchOptions,
    method,
    headers,
  };

  if (options.body !== undefined && options.body !== null && method !== 'GET' && method !== 'HEAD') {
    config.body =
      typeof options.body === 'string' || options.body instanceof FormData
        ? options.body
        : JSON.stringify(options.body);
  }

  const response = await fetch(`${API_BASE_URL}${normalizedEndpoint}`, config);

  if (
    response.status === 401 &&
    !isRetried &&
    !AUTH_NO_REFRESH_PATHS.has(normalizedEndpoint)
  ) {
    const nextToken = await refreshTokenOnce();
    if (nextToken) {
      return apiRequest(normalizedEndpoint, {
        ...fetchOptions,
        method,
        _retried: true,
      });
    }
    clearAuthSession();
  } else if (response.status === 401 && normalizedEndpoint !== '/auth/logout') {
    clearAuthSession();
  }

  const contentType = response.headers.get('content-type') || '';
  let payload = null;
  if (response.status !== 204) {
    payload = contentType.includes('application/json')
      ? await response.json().catch(() => null)
      : await response.text().catch(() => '');
  }

  if (!response.ok) {
    const message =
      (typeof payload === 'object' && (payload?.message || payload?.error)) ||
      `Request failed with status ${response.status}`;
    throw new ApiError(message, response.status, payload);
  }

  if (
    payload &&
    typeof payload === 'object' &&
    'success' in payload &&
    'data' in payload
  ) {
    return payload.data;
  }

  return payload;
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

export const api = {
  get: (endpoint, params, options = {}) =>
    apiRequest(`${endpoint}${buildQuery(params)}`, { ...options, method: 'GET' }),
  post: (endpoint, body, options = {}) =>
    apiRequest(endpoint, { ...options, method: 'POST', body }),
  put: (endpoint, body, options = {}) =>
    apiRequest(endpoint, { ...options, method: 'PUT', body }),
  patch: (endpoint, body, options = {}) =>
    apiRequest(endpoint, { ...options, method: 'PATCH', body }),
  delete: (endpoint, options = {}) =>
    apiRequest(endpoint, { ...options, method: 'DELETE' }),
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
  sendOtp: (email) =>
    api.post('/auth/send-otp', { email }),
  verifyOtp: async (email, otp) => {
    const res = await api.post('/auth/verify-otp', { email, otp });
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
      await api.post('/auth/logout', { refreshToken });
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

export default api;