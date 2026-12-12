const BASE_URL = (import.meta.env?.VITE_API_BASE_URL || 'http://localhost:5000/api')
  .replace(/\/+$/, '');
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

export class ApiConnectionError extends Error {}

export async function apiRequest(endpoint, options = {}) {
  const token = getAuthToken();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (token && !headers.has('Authorization')) headers.set('Authorization', 'Bearer ' + token);

  const url = BASE_URL + '/' + endpoint.replace(/^\/+/, '');
  let response;
  try {
    response = await fetch(url, { ...options, headers });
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

export default { apiRequest, post, getAuthToken, setAuthToken, mockDelay };
