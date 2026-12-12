<<<<<<< HEAD
const BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';
=======
const BASE_URL = (import.meta.env?.VITE_API_BASE_URL || 'http://localhost:5000/api')
  .replace(/\/+$/, '');
const TOKEN_KEY = 'workpulse_token';
>>>>>>> 0a967758ad2528a0d055d75b6fc01be502aa1579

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

<<<<<<< HEAD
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
=======
export class ApiConnectionError extends Error {}
>>>>>>> 0a967758ad2528a0d055d75b6fc01be502aa1579

export async function apiRequest(endpoint, options = {}) {
  const normalizedEndpoint = endpoint.startsWith('/')
    ? endpoint
    : `/${endpoint}`;
  const url = `${BASE_URL}${normalizedEndpoint}`;
  const isRetried = Boolean(options._retried);

  const token = getAuthToken();
<<<<<<< HEAD
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const { _retried, ...fetchOptions } = options;
=======
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (token && !headers.has('Authorization')) headers.set('Authorization', 'Bearer ' + token);
>>>>>>> 0a967758ad2528a0d055d75b6fc01be502aa1579

  const url = BASE_URL + '/' + endpoint.replace(/^\/+/, '');
  let response;
  try {
<<<<<<< HEAD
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
=======
    response = await fetch(url, { ...options, headers });
>>>>>>> 0a967758ad2528a0d055d75b6fc01be502aa1579
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new ApiConnectionError('Unable to reach the WorkPulse API.', { cause: error });
  }

  const contentType = response.headers.get('content-type') || '';
  let payload = null;
  if (response.status !== 204) {
    payload = contentType.includes('application/json') ? await response.json() : await response.text();
  }

  if (!response.ok) {
    if (response.status === 401) setAuthToken(null);
    const message = payload?.message || payload?.error || 'Request failed with status ' + response.status;
    const seconds = Number(response.headers.get('Retry-After'));
    if (response.status === 429 && Number.isInteger(seconds) && seconds > 0) {
      throw new Error(message + ' Try again in ' + seconds + ' seconds.');
    }
    throw new Error(message);
  }

  if (payload && typeof payload === 'object' && 'success' in payload && 'data' in payload) {
    return payload.data;
  }
  return payload;
}

function post(endpoint, data) {
  return apiRequest(endpoint, { method: 'POST', body: JSON.stringify(data) });
}

export function mockDelay(ms = 200) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
<<<<<<< HEAD

const apiClient = {
  getAuthToken,
  setAuthToken,
  getRefreshToken,
  setRefreshToken,
  apiRequest,
  mockDelay,
};
=======
>>>>>>> 0a967758ad2528a0d055d75b6fc01be502aa1579

export default { apiRequest, post, getAuthToken, setAuthToken, mockDelay };
