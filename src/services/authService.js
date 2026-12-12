import { apiRequest, mockDelay, setAuthToken } from './apiClient';

const USE_MOCK = String(import.meta.env.VITE_USE_MOCK || 'false').toLowerCase() === 'true';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const USER_KEY = 'workpulse_current_user';
const TOKEN_KEY = 'workpulse_auth_token';
const REFRESH_TOKEN_KEY = 'workpulse_refresh_token';
const USERS_DIRECTORY_KEY = 'workpulse_users_directory_v1';
const OTP_STORE_KEY = 'workpulse_email_otp_v1';
const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes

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

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors
  }
}

function loadRegisteredUsers() {
  const list = readJson(USERS_DIRECTORY_KEY, []);
  return Array.isArray(list) ? list : [];
}

function saveRegisteredUsers(users) {
  writeJson(USERS_DIRECTORY_KEY, users);
}

function generateSixDigitCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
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
  const resolvedAccessToken =
    accessToken || token || `mock-token-${Date.now()}`;
  const resolvedRefreshToken = refreshToken || '';
  const normalizedUser = normalizeUserObject(user);

  setAuthToken(resolvedAccessToken);

  const targetStorage = rememberMe ? localStorage : sessionStorage;
  const otherStorage = rememberMe ? sessionStorage : localStorage;

  try {
    otherStorage.removeItem(USER_KEY);
    otherStorage.removeItem(TOKEN_KEY);
    otherStorage.removeItem(REFRESH_TOKEN_KEY);

    targetStorage.setItem(USER_KEY, JSON.stringify(normalizedUser));
    targetStorage.setItem(TOKEN_KEY, resolvedAccessToken);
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

function formatNameFromEmail(email) {
  const rawName = String(email || '').split('@')[0] || 'WorkPulse Member';
  const cleaned = rawName
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();
  return cleaned || 'WorkPulse Member';
}

function decodeGoogleJwtPayload(credential) {
  if (!credential || typeof credential !== 'string') return null;
  const parts = credential.split('.');
  if (parts.length !== 3) return null;

  try {
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(
      base64.length + ((4 - (base64.length % 4)) % 4),
      '='
    );
    const binaryStr = atob(padded);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i += 1) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    const jsonStr = new TextDecoder().decode(bytes);
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
}

export const authService = {
  async requestEmailVerificationCode({ email, purpose = 'register' }) {
    const normalizedEmail = String(email || '').trim().toLowerCase();

    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      throw new Error('Please enter a valid email address first.');
    }

    if (USE_MOCK) {
      await mockDelay(300);
      const code = generateSixDigitCode();
      const expiresAt = Date.now() + OTP_TTL_MS;
      const store = readJson(OTP_STORE_KEY, {});

      store[normalizedEmail] = {
        code,
        purpose,
        expiresAt,
        verified: false,
      };
      writeJson(OTP_STORE_KEY, store);

      return {
        ok: true,
        email: normalizedEmail,
        expiresInSeconds: 300,
        previewCode: code,
        message: `6-digit verification code sent to ${normalizedEmail}.`,
      };
    }

    return apiRequest('/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify({ email: normalizedEmail, purpose }),
    });
  },

  async verifyEmailCode({ email, code }) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const cleanCode = String(code || '').trim();

    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      throw new Error('Please enter a valid email address.');
    }

    if (!/^\d{6}$/.test(cleanCode)) {
      throw new Error('Please enter the 6-digit verification code.');
    }

    if (USE_MOCK) {
      await mockDelay(250);
      const store = readJson(OTP_STORE_KEY, {});
      const record = store[normalizedEmail];

      if (!record || !record.code) {
        throw new Error('No verification code found. Please request a new code.');
      }

      if (Date.now() > record.expiresAt) {
        delete store[normalizedEmail];
        writeJson(OTP_STORE_KEY, store);
        throw new Error('Verification code expired. Please request a new code.');
      }

      if (record.code !== cleanCode) {
        throw new Error(
          'Invalid 6-digit verification code. Please check and try again.'
        );
      }

      store[normalizedEmail] = {
        ...record,
        verified: true,
        verifiedAt: Date.now(),
      };
      writeJson(OTP_STORE_KEY, store);

      return {
        ok: true,
        email: normalizedEmail,
        emailVerified: true,
        message: 'Email ownership verified successfully.',
      };
    }

    return apiRequest('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email: normalizedEmail, code: cleanCode }),
    });
  },

  async requestSignInCode({ email, password }) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const rawPassword = String(password || '');

    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      throw new Error('Please enter a valid email address.');
    }

    if (!rawPassword || rawPassword.length < 6) {
      throw new Error('Password must be at least 6 characters long.');
    }

    if (USE_MOCK) {
      await mockDelay(250);
      const users = loadRegisteredUsers();
      const existing = users.find(
        (u) => String(u.email || '').toLowerCase() === normalizedEmail
      );

      if (!existing) {
        throw new Error(
          'This email is not registered yet. Please create an account first or sign in with Google.'
        );
      }

      if (existing.provider === 'google' && !existing.password) {
        throw new Error(
          'This account uses Google Sign-In. Please click "Sign in with Google".'
        );
      }

      if (existing.password && existing.password !== rawPassword) {
        throw new Error('Invalid email or password. Please try again.');
      }

      const code = generateSixDigitCode();
      const store = readJson(OTP_STORE_KEY, {});
      store[normalizedEmail] = {
        code,
        purpose: 'signin',
        expiresAt: Date.now() + OTP_TTL_MS,
        verified: false,
      };
      writeJson(OTP_STORE_KEY, store);

      return {
        ok: true,
        email: normalizedEmail,
        previewCode: code,
        message: '6-digit verification code sent.',
      };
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
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const rawPassword = String(password || '');
    const cleanCode = String(code || '').trim();

    if (!/^\d{6}$/.test(cleanCode)) {
      throw new Error('Please enter the 6-digit verification code.');
    }

    if (USE_MOCK) {
      await mockDelay(250);
      await this.verifyEmailCode({ email: normalizedEmail, code: cleanCode });

      const users = loadRegisteredUsers();
      const idx = users.findIndex(
        (u) => String(u.email || '').toLowerCase() === normalizedEmail
      );
      const existing = idx >= 0 ? users[idx] : null;

      if (!existing) {
        throw new Error(
          'This email is not registered yet. Please create an account first.'
        );
      }

      if (existing.password && existing.password !== rawPassword) {
        throw new Error('Invalid email or password. Please try again.');
      }

      const role = resolveUserRole(normalizedEmail, existing.role || 'member');
      const record = {
        ...existing,
        role,
        emailVerified: true,
      };

      const next = [...users];
      next[idx] = record;
      saveRegisteredUsers(next);

      const otpStore = readJson(OTP_STORE_KEY, {});
      if (otpStore[normalizedEmail]) {
        delete otpStore[normalizedEmail];
        writeJson(OTP_STORE_KEY, otpStore);
      }

      return persistSession(
        record,
        {
          accessToken: `mock-access-${Date.now()}`,
          refreshToken: `mock-refresh-${Date.now()}`,
        },
        rememberMe
      );
    }

    await this.verifyEmailCode({ email: normalizedEmail, code: cleanCode });

    return this.login({
      email: normalizedEmail,
      password: rawPassword,
      rememberMe,
    });
  },

  async login({ email, password, rememberMe = true }) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const rawPassword = String(password || '');

    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      throw new Error('Please enter a valid email address.');
    }

    if (!rawPassword || rawPassword.length < 6) {
      throw new Error('Password must be at least 6 characters long.');
    }

    if (USE_MOCK) {
      await mockDelay();
      const users = loadRegisteredUsers();
      const existingIndex = users.findIndex(
        (u) => String(u.email || '').toLowerCase() === normalizedEmail
      );
      const existingUser = existingIndex >= 0 ? users[existingIndex] : null;

      if (!existingUser) {
        throw new Error(
          'This email is not registered yet. Please create an account first or sign in with Google.'
        );
      }

      if (existingUser.provider === 'google' && !existingUser.password) {
        throw new Error(
          'This account uses Google Sign-In. Please click "Sign in with Google".'
        );
      }

      if (existingUser.password !== rawPassword) {
        throw new Error('Invalid email or password. Please try again.');
      }

      if (existingUser.emailVerified === false) {
        throw new Error(
          'This email address has not been verified yet. Please verify your email first.'
        );
      }

      const resolvedRole = resolveUserRole(
        normalizedEmail,
        existingUser.role || 'member'
      );
      if (existingUser.role !== resolvedRole) {
        const updatedUsers = [...users];
        updatedUsers[existingIndex] = { ...existingUser, role: resolvedRole };
        saveRegisteredUsers(updatedUsers);
      }

      const safeUser = {
        id: existingUser.id,
        name: existingUser.name || formatNameFromEmail(normalizedEmail),
        email: existingUser.email,
        role: resolvedRole,
        avatar: existingUser.avatar || '',
        provider: existingUser.provider || 'email',
        emailVerified: true,
      };

      return persistSession(
        safeUser,
        {
          accessToken: `mock-access-${Date.now()}`,
          refreshToken: `mock-refresh-${Date.now()}`,
        },
        rememberMe
      );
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

    if (USE_MOCK) {
      await mockDelay();
      const users = loadRegisteredUsers();
      const alreadyExists = users.some(
        (u) => String(u.email || '').toLowerCase() === normalizedEmail
      );

      if (alreadyExists) {
        throw new Error(
          'An account with this email already exists. Please sign in.'
        );
      }

      const otpStore = readJson(OTP_STORE_KEY, {});
      const otpRecord = otpStore[normalizedEmail];
      const isCodeVerified =
        Boolean(emailVerified) ||
        Boolean(
          otpRecord?.verified &&
            Date.now() <= (otpRecord?.expiresAt || 0) + 15 * 60 * 1000
        );

      if (!isCodeVerified) {
        throw new Error(
          'Please verify your email address with the 6-digit code before creating your account.'
        );
      }

      const newRecord = {
        id: `user-${Date.now()}`,
        name: cleanName,
        email: normalizedEmail,
        password: rawPassword,
        role: cleanRole,
        avatar: '',
        provider: 'email',
        emailVerified: true,
      };

      saveRegisteredUsers([newRecord, ...users]);

      if (otpStore[normalizedEmail]) {
        delete otpStore[normalizedEmail];
        writeJson(OTP_STORE_KEY, otpStore);
      }

      const safeUser = {
        id: newRecord.id,
        name: newRecord.name,
        email: newRecord.email,
        role: newRecord.role,
        avatar: newRecord.avatar,
        provider: newRecord.provider,
        emailVerified: true,
      };

      return persistSession(
        safeUser,
        {
          accessToken: `mock-access-${Date.now()}`,
          refreshToken: `mock-refresh-${Date.now()}`,
        },
        true
      );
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
    const idToken = String(credential || '').trim();
    if (!idToken) {
      throw new Error('Google credential is missing. Please try again.');
    }

    if (USE_MOCK) {
      await mockDelay();
      const payload = decodeGoogleJwtPayload(idToken);
      const email = String(payload?.email || '').trim().toLowerCase();

      if (!email) {
        throw new Error('Could not read email from Google account.');
      }

      const name =
        String(payload?.name || '').trim() || formatNameFromEmail(email);
      const avatar = String(payload?.picture || '').trim();
      const isVerified = payload?.email_verified !== false;

      const users = loadRegisteredUsers();
      const existingIndex = users.findIndex(
        (u) => String(u.email || '').toLowerCase() === email
      );

      let activeRecord;
      if (existingIndex >= 0) {
        const resolvedRole = resolveUserRole(
          email,
          users[existingIndex].role || role
        );
        activeRecord = {
          ...users[existingIndex],
          name: users[existingIndex].name || name,
          role: resolvedRole,
          avatar: avatar || users[existingIndex].avatar || '',
          provider: 'google',
          emailVerified: isVerified,
        };
        const updatedList = [...users];
        updatedList[existingIndex] = activeRecord;
        saveRegisteredUsers(updatedList);
      } else {
        activeRecord = {
          id: `google-${payload?.sub || Date.now()}`,
          name,
          email,
          role: resolveUserRole(email, role),
          avatar,
          provider: 'google',
          emailVerified: isVerified,
        };
        saveRegisteredUsers([activeRecord, ...users]);
      }

      const safeUser = {
        id: activeRecord.id,
        name: activeRecord.name,
        email: activeRecord.email,
        role: activeRecord.role,
        avatar: activeRecord.avatar,
        provider: activeRecord.provider,
        emailVerified: activeRecord.emailVerified,
      };

      return persistSession(
        safeUser,
        {
          accessToken: `google-access-${Date.now()}`,
          refreshToken: `google-refresh-${Date.now()}`,
        },
        true
      );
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
    const refreshToken = this.getRefreshToken();
    if (!refreshToken || USE_MOCK) return null;

    try {
      const data = await apiRequest('/auth/refresh', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });

      const nextAccessToken = data?.accessToken || data?.token || null;
      if (nextAccessToken) {
        setAuthToken(nextAccessToken);
        const storage = getActiveStorage();
        storage.setItem(TOKEN_KEY, nextAccessToken);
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

    setAuthToken(null);
    try {
      localStorage.removeItem(USER_KEY);
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(REFRESH_TOKEN_KEY);
      sessionStorage.removeItem(USER_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(REFRESH_TOKEN_KEY);
    } catch {
      // Ignore storage errors
    }
  },

  getCurrentUser() {
    const rawUser = readSessionUser();
    const user = normalizeUserObject(rawUser);
    if (!user) return null;

    try {
      const savedToken =
        localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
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