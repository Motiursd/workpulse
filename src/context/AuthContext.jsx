import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import { authService } from "../services/authService";
import { hasPermission, ROLES } from "../utils/permissions";

const AuthContext = createContext(null);

function normalizeErrorMessage(err, fallback = "Authentication request failed.") {
  if (!err) return fallback;
  if (typeof err === "string") return err;
  return err.message || fallback;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      return authService.getCurrentUser();
    } catch {
      return null;
    }
  });
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState(null);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const login = useCallback(async (credentials) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const data = await authService.login(credentials);
      const nextUser = data?.user ?? authService.getCurrentUser() ?? null;
      setUser(nextUser);
      return data;
    } catch (err) {
      const message = normalizeErrorMessage(err, "Unable to sign in.");
      setAuthError(message);
      throw new Error(message);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const register = useCallback(async (userData) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const data = await authService.register(userData);
      const nextUser = data?.user ?? authService.getCurrentUser() ?? null;
      setUser(nextUser);
      return data;
    } catch (err) {
      const message = normalizeErrorMessage(err, "Unable to create account.");
      setAuthError(message);
      throw new Error(message);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const loginWithGoogle = useCallback(async (payload) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const data = await authService.loginWithGoogle(payload);
      const nextUser = data?.user ?? authService.getCurrentUser() ?? null;
      setUser(nextUser);
      return data;
    } catch (err) {
      const message = normalizeErrorMessage(err, "Unable to continue with Google.");
      setAuthError(message);
      throw new Error(message);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const updateProfile = useCallback((updatedFields = {}) => {
    setUser((prev) => {
      if (!prev) return prev;
      const nextUser = { ...prev, ...updatedFields };
      try {
        localStorage.setItem("workpulse_user", JSON.stringify(nextUser));
        localStorage.setItem("workpulse_current_user", JSON.stringify(nextUser));
      } catch {
        // Ignore storage errors
      }
      return nextUser;
    });
  }, []);

  const logout = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await authService.logout();
    } catch (err) {
      setAuthError(normalizeErrorMessage(err, "Signed out locally with warnings."));
    } finally {
      setUser(null);
      setAuthLoading(false);
    }
  }, []);

  const can = useCallback(
    (permission) => hasPermission(user?.role || ROLES.MEMBER, permission),
    [user?.role]
  );

  const value = useMemo(
    () => ({
      user,
      role: user?.role || ROLES.MEMBER,
      isAuthenticated: Boolean(user),
      authLoading,
      authError,
      login,
      register,
      loginWithGoogle,
      updateProfile,
      logout,
      can,
      clearAuthError,
    }),
    [
      user,
      authLoading,
      authError,
      login,
      register,
      loginWithGoogle,
      updateProfile,
      logout,
      can,
      clearAuthError,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}

export default AuthContext;