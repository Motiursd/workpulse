import { apiRequest, setAuthToken } from './apiClient';

const USE_MOCK =
  String(import.meta.env.VITE_USE_MOCK || 'false').toLowerCase() === 'true';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const USER_KEY = 'workpulse_current_user';
const TOKEN_KEY = 'workpulse_auth_token';
const LEGACY_TOKEN_KEY = 'workpulse_token';
const REFRESH_TOKEN_KEY = 'workpulse_refresh_token';
const SESSION_KEY = 'workpulse_session';

const ADMIN_EMAILS = ['motiur0883@gmail.com'];

function resolveUserRole(email, requestedRole = 'member') {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (
    ADMIN_EMAILS.includes(normalizedEmail) ||
    String(requestedRole || '').trim().toLowerCase() === 'admin'
  ) {
    return 'admin';
  }
  return String(requestedRole || 'member').trim() || 'member';
}

function normalizeUserObject(rawUser, fallbackRole = 'member') {
  if (!rawUser || typeof rawUser !== 'object') return null;
  const email = String(rawUser.email || '').trim().toLowerCase();
  return {
    ...rawUser,
    email,
    role: resolveUserRole(email, rawUser.role || fallbackRole),
  };
}

function getActiveStorage() {
  try {
    if (localStorage.getItem(USER_KEY) || localStorage.getItem(TOKEN_KEY)) {
      return localStorage;
    }
    if (sessionStorage.getItem(USER_KEY) || sessionStorage.getItem(TOKEN_KEY)) {
      return sessionStorage;
    }
  } catch {
    // Ignore storage errors
  }
  return localStorage;
}

function persistSession(
  user,
  { accessToken = null, refreshToken = null, token = null } = {},
  rememberMe = true
) {
  const resolvedAccessToken = accessToken || token || null;
  const resolvedRefreshToken = refreshToken || '';
  const normalizedUser = normalizeUserObject(user);

  if (resolvedAccessToken) {
    setAuthToken(resolvedAccessToken);
  }

  const targetStorage = rememberMe ? localStorage : sessionStorage;
  const otherStorage = rememberMe ? sessionStorage : localStorage;

  try {
    otherStorage.removeItem(USER_KEY);
    otherStorage.removeItem(TOKEN_KEY);
    otherStorage.removeItem(LEGACY_TOKEN_KEY);
    otherStorage.removeItem(REFRESH_TOKEN_KEY);
    otherStorage.removeItem(SESSION_KEY);

    if (normalizedUser) {
      targetStorage.setItem(USER_KEY, JSON.stringify(normalizedUser));
    }
    if (resolvedAccessToken) {
      targetStorage.setItem(TOKEN_KEY, resolvedAccessToken);
      targetStorage.setItem(LEGACY_TOKEN_KEY, resolvedAccessToken);
    } else {
      targetStorage.removeItem(TOKEN_KEY);
      targetStorage.removeItem(LEGACY_TOKEN_KEY);
    }
    if (resolvedRefreshToken) {
      targetStorage.setItem(REFRESH_TOKEN_KEY, resolvedRefreshToken);
    } else {
      targetStorage.removeItem(REFRESH_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors
  }

  return {
    user: normalizedUser,
    token: resolvedAccessToken,
    accessToken: resolvedAccessToken,
    refreshToken: resolvedRefreshToken || null,
  };
}

function readSessionUser() {
  try {
    const raw =
      localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function clearAllAuthStorage() {
  setAuthToken(null);
  const keys = [
    USER_KEY,
    TOKEN_KEY,
    LEGACY_TOKEN_KEY,
    REFRESH_TOKEN_KEY,
    SESSION_KEY,
    'workpulse_user',
  ];
  try {
    for (const key of keys) {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

function assertRealAuthEnabled(actionName) {
  if (USE_MOCK) {
    throw new Error(
      `Mock authentication is disabled for ${actionName}. Set VITE_USE_MOCK=false to use the API.`
    );
  }
}

export const authService = {
  async requestEmailVerificationCode({ email, purpose = 'register' }) {
    assertRealAuthEnabled('email verification');
    const normalizedEmail = String(email || '').trim().toLowerCase();

    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      throw new Error('Please enter a valid email address first.');
    }

    return apiRequest('/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify({ email: normalizedEmail, purpose }),
    });
  },

  async verifyEmailCode({ email, code }) {
    assertRealAuthEnabled('OTP verification');
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const cleanCode = String(code || '').trim();

    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      throw new Error('Please enter a valid email address.');
    }

    if (!/^\d{6}$/.test(cleanCode)) {
      throw new Error('Please enter the 6-digit verification code.');
    }

    return apiRequest('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email: normalizedEmail, code: cleanCode }),
    });
  },

  async requestSignInCode({ email, password }) {
    assertRealAuthEnabled('sign-in OTP');
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const rawPassword = String(password || '');

    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      throw new Error('Please enter a valid email address.');
    }

    if (!rawPassword || rawPassword.length < 6) {
      throw new Error('Password must be at least 6 characters long.');
    }

    return apiRequest('/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify({
        email: normalizedEmail,
        password: rawPassword,
        purpose: 'signin',
      }),
    });
  },

  async verifySignInCode({ email, password, code, rememberMe = true }) {
    assertRealAuthEnabled('sign-in verification');
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const rawPassword = String(password || '');
    const cleanCode = String(code || '').trim();

    if (!/^\d{6}$/.test(cleanCode)) {
      throw new Error('Please enter the 6-digit verification code.');
    }

    await this.verifyEmailCode({ email: normalizedEmail, code: cleanCode });

    return this.login({
      email: normalizedEmail,
      password: rawPassword,
      rememberMe,
    });
  },

  async login({ email, password, rememberMe = true }) {
    assertRealAuthEnabled('login');
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const rawPassword = String(password || '');

    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      throw new Error('Please enter a valid email address.');
    }

    if (!rawPassword || rawPassword.length < 6) {
      throw new Error('Password must be at least 6 characters long.');
    }

    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: normalizedEmail, password: rawPassword }),
    });

    const resolvedUser = normalizeUserObject(data?.user);

    if (resolvedUser) {
      persistSession(
        resolvedUser,
        {
          accessToken: data?.accessToken || data?.token || null,
          refreshToken: data?.refreshToken || null,
        },
        rememberMe
      );
    }

    return { ...data, user: resolvedUser };
  },

  async register({
    name,
    email,
    password,
    role = 'member',
    emailVerified = false,
  }) {
    assertRealAuthEnabled('registration');
    const cleanName = String(name || '').trim();
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const rawPassword = String(password || '');
    const cleanRole = resolveUserRole(normalizedEmail, role);

    if (!cleanName || !normalizedEmail || !rawPassword) {
      throw new Error('Name, email, and password are required.');
    }

    if (!EMAIL_REGEX.test(normalizedEmail)) {
      throw new Error('Please enter a valid email address.');
    }

    if (rawPassword.length < 6) {
      throw new Error('Password must be at least 6 characters long.');
    }

    const data = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: cleanName,
        email: normalizedEmail,
        password: rawPassword,
        role: cleanRole,
        emailVerified: Boolean(emailVerified),
      }),
    });

    const resolvedUser = normalizeUserObject(data?.user, cleanRole);

    if (resolvedUser) {
      persistSession(
        resolvedUser,
        {
          accessToken: data?.accessToken || data?.token || null,
          refreshToken: data?.refreshToken || null,
        },
        true
      );
    }

    return { ...data, user: resolvedUser };
  },

  async loginWithGoogle({ credential, role = 'member' }) {
    assertRealAuthEnabled('Google sign-in');
    const idToken = String(credential || '').trim();
    if (!idToken) {
      throw new Error('Google credential is missing. Please try again.');
    }

    const data = await apiRequest('/auth/google', {
      method: 'POST',
      body: JSON.stringify({
        credential: idToken,
        role: String(role || 'member').trim(),
      }),
    });

    const resolvedUser = normalizeUserObject(data?.user, role);

    if (resolvedUser) {
      persistSession(
        resolvedUser,
        {
          accessToken: data?.accessToken || data?.token || null,
          refreshToken: data?.refreshToken || null,
        },
        true
      );
    }

    return { ...data, user: resolvedUser };
  },

  async refreshAccessToken() {
    if (USE_MOCK) return null;
    const refreshToken = this.getRefreshToken();

    try {
      const data = await apiRequest('/auth/refresh', {
        method: 'POST',
        body: JSON.stringify(refreshToken ? { refreshToken } : {}),
      });

      const nextAccessToken = data?.accessToken || data?.token || null;
      if (nextAccessToken) {
        setAuthToken(nextAccessToken);
        const storage = getActiveStorage();
        storage.setItem(TOKEN_KEY, nextAccessToken);
        storage.setItem(LEGACY_TOKEN_KEY, nextAccessToken);
      }
      return nextAccessToken;
    } catch {
      return null;
    }
  },

  async logout() {
    const currentUser = readSessionUser();
    const refreshToken = this.getRefreshToken();

    if (!USE_MOCK) {
      try {
        await apiRequest('/auth/logout', {
          method: 'POST',
          body: JSON.stringify({
            email: currentUser?.email || '',
            refreshToken: refreshToken || '',
          }),
        });
      } catch {
        // Ignore server logout error and still clear local session
      }
    }

    clearAllAuthStorage();
  },

  getCurrentUser() {
    const rawUser = readSessionUser();
    const user = normalizeUserObject(rawUser);
    if (!user) return null;

    try {
      const savedToken =
        localStorage.getItem(TOKEN_KEY) ||
        sessionStorage.getItem(TOKEN_KEY) ||
        localStorage.getItem(LEGACY_TOKEN_KEY) ||
        sessionStorage.getItem(LEGACY_TOKEN_KEY);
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
      return (
        localStorage.getItem(TOKEN_KEY) ||
        sessionStorage.getItem(TOKEN_KEY) ||
        localStorage.getItem(LEGACY_TOKEN_KEY) ||
        sessionStorage.getItem(LEGACY_TOKEN_KEY) ||
        null
      );
    } catch {
      return null;
    }
  },

  getRefreshToken() {
    try {
      return (
        localStorage.getItem(REFRESH_TOKEN_KEY) ||
        sessionStorage.getItem(REFRESH_TOKEN_KEY) ||
        null
      );
    } catch {
      return null;
    }
  },
};

export default authService;
