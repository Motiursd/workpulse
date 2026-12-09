import React, { createContext, useContext, useState, useEffect } from 'react';

const AuthContext = createContext(null);

const STORAGE_KEY = 'workpulse_user';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [authError, setAuthError] = useState(null);

  useEffect(() => {
    try {
      if (user) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [user]);

  const login = async (credentials = {}) => {
    try {
      setAuthError(null);
      const email = (credentials.email || '').trim();
      const loggedInUser = {
        name:
          (credentials.name || '').trim() ||
          (email ? email.split('@')[0] : 'WorkPulse User'),
        email,
        role: credentials.role || 'Member',
      };
      setUser(loggedInUser);
      return loggedInUser;
    } catch (err) {
      setAuthError('Failed to sign in');
      throw err;
    }
  };

  const register = async (data = {}) => {
    try {
      setAuthError(null);
      const email = (data.email || '').trim();
      const newUser = {
        name: (data.name || '').trim() || 'New Member',
        email,
        role: data.role || 'Member',
      };
      setUser(newUser);
      return newUser;
    } catch (err) {
      setAuthError('Failed to register');
      throw err;
    }
  };

  const updateProfile = (updatedFields = {}) => {
    setUser((prev) => (prev ? { ...prev, ...updatedFields } : prev));
  };

  const logout = () => {
    setAuthError(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        authError,
        login,
        register,
        updateProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}

export default AuthContext;