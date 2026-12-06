import { createContext, useContext, useState } from 'react';
import { authService } from '../services/authService';
import { hasPermission, ROLES } from '../utils/permissions';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => authService.getCurrentUser());
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState(null);

  async function login(credentials) {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const data = await authService.login(credentials);
      setUser(data.user || null);
      return data;
    } catch (err) {
      setAuthError(err.message);
      throw err;
    } finally {
      setAuthLoading(false);
    }
  }

  async function register(userData) {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const data = await authService.register(userData);
      setUser(data.user || null);
      return data;
    } catch (err) {
      setAuthError(err.message);
      throw err;
    } finally {
      setAuthLoading(false);
    }
  }

  async function logout() {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await authService.logout();
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }

  function can(permission) {
    return hasPermission(user?.role, permission);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user?.role || ROLES.MEMBER,
        isAuthenticated: Boolean(user),
        authLoading,
        authError,
        login,
        register,
        logout,
        can,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}