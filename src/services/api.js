const STORAGE_USERS_KEY = 'workpulse_users';
const STORAGE_SESSION_KEY = 'workpulse_session';

function getStoredUsers() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_USERS_KEY)) || [];
  } catch {
    return [];
  }
}

export const authAPI = {
  async register({ name, email, password, role = 'Member' }) {
    const cleanEmail = email.trim().toLowerCase();
    const users = getStoredUsers();

    if (users.some((u) => u.email === cleanEmail)) {
      return { success: false, message: 'An account with this email already exists.' };
    }

    const newUser = {
      id: Date.now(),
      name: name.trim(),
      email: cleanEmail,
      password,
      role,
    };

    localStorage.setItem(STORAGE_USERS_KEY, JSON.stringify([...users, newUser]));

    const sessionUser = { id: newUser.id, name: newUser.name, email: newUser.email, role: newUser.role };
    localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(sessionUser));

    return { success: true, user: sessionUser };
  },

  async login({ email, password }) {
    const cleanEmail = email.trim().toLowerCase();
    const users = getStoredUsers();
    const matched = users.find((u) => u.email === cleanEmail && u.password === password);

    if (!matched) {
      return { success: false, message: 'Invalid email or password.' };
    }

    const sessionUser = { id: matched.id, name: matched.name, email: matched.email, role: matched.role };
    localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(sessionUser));

    return { success: true, user: sessionUser };
  },

  logout() {
    localStorage.removeItem(STORAGE_SESSION_KEY);
  },

  getCurrentUser() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_SESSION_KEY));
    } catch {
      return null;
    }
  },
};