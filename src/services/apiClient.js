const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';
const TOKEN_KEY = 'workpulse_token';

export function getAuthToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export async function apiRequest(endpoint, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const url = `${BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  try {
    const response = await fetch(url, {
      ...options,
      headers,
    });

    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json')
      ? await response.json()
      : await response.text();

    if (!response.ok) {
      if (response.status === 401) {
        setAuthToken(null);
      }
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
  apiRequest,
  mockDelay,
};

export default apiClient;