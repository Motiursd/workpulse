const BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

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
      if (sessionStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(LEGACY_TOKEN_KEY)) {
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

let activeRefreshPromise = null;

async function refreshAccessTokenOnce() {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    const refreshToken = getRefreshToken();
    if (!refreshToken) return null;

    try {
      const response = await fetch(`${BASE_URL}/auth/refresh`, {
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
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

export async function apiRequest(endpoint, options = {}) {
  const normalizedEndpoint = endpoint.startsWith('/')
    ? endpoint
    : `/${endpoint}`;
  const url = `${BASE_URL}${normalizedEndpoint}`;
  const isRetried = Boolean(options._retried);

  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const { _retried, ...fetchOptions } = options;

  try {
    const response = await fetch(url, {
      ...fetchOptions,
      headers,
    });

    if (
      response.status === 401 &&
      !isRetried &&
      !AUTH_NO_REFRESH_PATHS.has(normalizedEndpoint)
    ) {
      const nextToken = await refreshAccessTokenOnce();
      if (nextToken) {
        return apiRequest(normalizedEndpoint, {
          ...fetchOptions,
          _retried: true,
        });
      }
      setAuthToken(null);
    } else if (response.status === 401 && normalizedEndpoint !== '/auth/logout') {
      setAuthToken(null);
    }

    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json')
      ? await response.json()
      : await response.text();

    if (!response.ok) {
      const message =
        (typeof payload === 'object' && (payload?.message || payload?.error)) ||
        `Request failed with status ${response.status}`;
      throw new Error(message);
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
  } catch (error) {
    throw new Error(error?.message || 'Network error occurred');
  }
}

export function mockDelay(ms = 200) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const apiClient = {
  getAuthToken,
  setAuthToken,
  getRefreshToken,
  setRefreshToken,
  apiRequest,
  mockDelay,
};

export default apiClient;