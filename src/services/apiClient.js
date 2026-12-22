const RAW_API_BASE = String(
  import.meta.env?.VITE_API_BASE_URL ||
    import.meta.env?.VITE_API_URL ||
    'http://localhost:5000/api'
).trim();

function normalizeApiBase(raw) {
  const cleaned = raw
    .split('](')[0]
    .replace(/[\[\]()\s]+/g, '')
    .replace(/\/+$/, '');

  if (!cleaned) return 'http://localhost:5000/api';
  if (/\/api$/i.test(cleaned)) return cleaned;
  return `${cleaned}/api`;
}

const BASE_URL = normalizeApiBase(RAW_API_BASE);

const TOKEN_KEY = 'workpulse_auth_token';
const LEGACY_TOKEN_KEY = 'workpulse_token';
const REFRESH_TOKEN_KEY = 'workpulse_refresh_token';

const AUTH_NO_REFRESH_PATHS = new Set([
  '/auth/login',
  '/auth/register',
  '/auth/google',
  '/auth/refresh',
  '/auth/send-otp',
  '/auth/verify-otp',
]);

export class ApiConnectionError extends Error {
  constructor(message, options) {
    super(message);
    this.name = 'ApiConnectionError';
    if (options?.cause) {
      this.cause = options.cause;
    }
  }
}

function readFromAnyStorage(key) {
  try {
    return (
      localStorage.getItem(key) || sessionStorage.getItem(key) || null
    );
  } catch {
    return null;
  }
}

export function getAuthToken() {
  return readFromAnyStorage(TOKEN_KEY) || readFromAnyStorage(LEGACY_TOKEN_KEY);
}

export function setAuthToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
      localStorage.setItem(LEGACY_TOKEN_KEY, token);
      if (
        sessionStorage.getItem(TOKEN_KEY) ||
        sessionStorage.getItem(LEGACY_TOKEN_KEY)
      ) {
        sessionStorage.setItem(TOKEN_KEY, token);
        sessionStorage.setItem(LEGACY_TOKEN_KEY, token);
      }
    } else {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(LEGACY_TOKEN_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(LEGACY_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getRefreshToken() {
  return readFromAnyStorage(REFRESH_TOKEN_KEY);
}

export function setRefreshToken(refreshToken) {
  try {
    if (refreshToken) {
      localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
      if (sessionStorage.getItem(REFRESH_TOKEN_KEY)) {
        sessionStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
      }
    } else {
      localStorage.removeItem(REFRESH_TOKEN_KEY);
      sessionStorage.removeItem(REFRESH_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearAuthSession() {
  setAuthToken(null);
  setRefreshToken(null);
}

let activeRefreshPromise = null;

async function refreshAccessTokenOnce() {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    const refreshToken = getRefreshToken();

    try {
      const response = await fetch(`${BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(refreshToken ? { refreshToken } : {}),
      });

      if (!response.ok) return null;

      const data = await response.json().catch(() => null);
      const payload = data?.data && typeof data.data === 'object' ? data.data : data;
      const nextToken =
        payload?.accessToken || payload?.token || data?.accessToken || null;
      const nextRefresh =
        payload?.refreshToken || data?.refreshToken || null;

      if (nextToken) {
        setAuthToken(nextToken);
      }
      if (nextRefresh) {
        setRefreshToken(nextRefresh);
      }
      return nextToken;
    } catch {
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

function resolveRequestUrl(endpoint) {
  if (/^https?:\/\//i.test(endpoint)) {
    return endpoint;
  }

  const withSlash = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  if (withSlash === '/api') {
    return BASE_URL;
  }
  if (withSlash.startsWith('/api/')) {
    return `${BASE_URL.replace(/\/api$/i, '')}${withSlash}`;
  }
  return `${BASE_URL}${withSlash}`;
}

export async function apiRequest(endpoint, options = {}) {
  const url = resolveRequestUrl(endpoint);
  const parsedUrl = new URL(url);
  const normalizedEndpoint = parsedUrl.pathname.replace(/^\/api(?=\/|$)/i, '') || '/';
  const isRetried = Boolean(options._retried);

  const token = getAuthToken();
  const headers = new Headers(options.headers);
  const isFormData =
    typeof FormData !== 'undefined' && options.body instanceof FormData;

  if (!isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const { _retried, ...fetchOptions } = options;

  let response;
  try {
    response = await fetch(url, {
      credentials: 'include',
      ...fetchOptions,
      headers,
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new ApiConnectionError('Unable to reach the WorkPulse API.', {
      cause: error,
    });
  }

  if (
    response.status === 401 &&
    !isRetried &&
    !AUTH_NO_REFRESH_PATHS.has(normalizedEndpoint)
  ) {
    const nextToken = await refreshAccessTokenOnce();
    if (nextToken) {
      return apiRequest(url, {
        ...fetchOptions,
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
    const seconds = Number(response.headers.get('Retry-After'));
    const finalMessage =
      response.status === 429 && Number.isInteger(seconds) && seconds > 0
        ? `${message} Try again in ${seconds} seconds.`
        : message;

    const err = new Error(finalMessage);
    err.status = response.status;
    err.payload = payload;
    err.data = payload;
    throw err;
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

function serializeBody(data) {
  if (data === undefined) return undefined;
  if (
    (typeof FormData !== 'undefined' && data instanceof FormData) ||
    typeof data === 'string'
  ) {
    return data;
  }
  return JSON.stringify(data);
}

export function get(endpoint, options = {}) {
  return apiRequest(endpoint, { ...options, method: 'GET' });
}

export function post(endpoint, data, options = {}) {
  return apiRequest(endpoint, {
    ...options,
    method: 'POST',
    body: serializeBody(data),
  });
}

export function put(endpoint, data, options = {}) {
  return apiRequest(endpoint, {
    ...options,
    method: 'PUT',
    body: serializeBody(data),
  });
}

export function patch(endpoint, data, options = {}) {
  return apiRequest(endpoint, {
    ...options,
    method: 'PATCH',
    body: serializeBody(data),
  });
}

export function del(endpoint, options = {}) {
  return apiRequest(endpoint, { ...options, method: 'DELETE' });
}

export function mockDelay(ms = 200) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const apiClient = {
  getAuthToken,
  setAuthToken,
  getRefreshToken,
  setRefreshToken,
  clearAuthSession,
  apiRequest,
  get,
  post,
  put,
  patch,
  delete: del,
  mockDelay,
  ApiConnectionError,
};

export { apiClient };
export default apiClient;
