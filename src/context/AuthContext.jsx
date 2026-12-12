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

function clearAuthStorage() {
  try {
    localStorage.removeItem("workpulse_token");
    localStorage.removeItem("workpulse_refresh_token");
    localStorage.removeItem("workpulse_session");
    localStorage.removeItem("workpulse_user");
    localStorage.removeItem("workpulse_current_user");
    sessionStorage.removeItem("workpulse_token");
    sessionStorage.removeItem("workpulse_refresh_token");
    sessionStorage.removeItem("workpulse_current_user");
  } catch {
    // Ignore storage errors
  }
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
  const [authError, setAuthError] = useState("");

  const clearAuthError = useCallback(() => {
    setAuthError("");
  }, []);

  const refreshUser = useCallback(() => {
    try {
      const current = authService.getCurrentUser();
      setUser(current || null);
      return current || null;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  const login = useCallback(async ({ email, password, rememberMe = true }) => {
    setAuthLoading(true);
    setAuthError("");
    try {
      const result = await authService.login({ email, password, rememberMe });
      const nextUser = result?.user || authService.getCurrentUser();
      setUser(nextUser || null);
      return { ok: true, user: nextUser, data: result };
    } catch (err) {
      const message = normalizeErrorMessage(err, "Unable to sign in.");
      setAuthError(message);
      return { ok: false, error: message };
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const register = useCallback(
    async ({ name, email, password, role = ROLES.MEMBER, emailVerified = false }) => {
      setAuthLoading(true);
      setAuthError("");
      try {
        const result = await authService.register({
          name,
          email,
          password,
          role,
          emailVerified,
        });
        const nextUser = result?.user || authService.getCurrentUser();
        setUser(nextUser || null);
        return { ok: true, user: nextUser, data: result };
      } catch (err) {
        const message = normalizeErrorMessage(err, "Unable to create account.");
        setAuthError(message);
        return { ok: false, error: message };
      } finally {
        setAuthLoading(false);
      }
    },
    []
  );

  const loginWithGoogle = useCallback(
    async ({ credential, role = ROLES.MEMBER }) => {
      setAuthLoading(true);
      setAuthError("");
      try {
        const result = await authService.loginWithGoogle({ credential, role });
        if (result?.requiresOtp) {
          return {
            ok: true,
            requiresOtp: true,
            email: result.email,
            previewCode: result.previewCode,
            message: result.message,
          };
        }
        const nextUser = result?.user || authService.getCurrentUser();
        setUser(nextUser || null);
        return { ok: true, user: nextUser, data: result };
      } catch (err) {
        const message = normalizeErrorMessage(err, "Google sign-in failed.");
        setAuthError(message);
        return { ok: false, error: message };
      } finally {
        setAuthLoading(false);
      }
    },
    []
  );

  const logout = useCallback(async () => {
    setAuthLoading(true);
    setAuthError("");
    try {
      await authService.logout();
    } catch {
      // Ignore logout error and still clear local state
    } finally {
      clearAuthStorage();
      setUser(null);
      setAuthLoading(false);
    }
  }, []);

  const role = user?.role || ROLES.MEMBER;
  const isAuthenticated = Boolean(user);
  const isAdmin = role === ROLES.ADMIN;

  const can = useCallback(
    (permission) => hasPermission(role, permission),
    [role]
  );

  const value = useMemo(
    () => ({
      user,
      role,
      isAuthenticated,
      isAdmin,
      authLoading,
      loading: authLoading,
      authError,
      error: authError,
      login,
      register,
      loginWithGoogle,
      logout,
      refreshUser,
      clearAuthError,
      can,
      hasPermission: can,
    }),
    [
      user,
      role,
      isAuthenticated,
      isAdmin,
      authLoading,
      authError,
      login,
      register,
      loginWithGoogle,
      logout,
      refreshUser,
      clearAuthError,
      can,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }
  return ctx;
}

export default AuthContext;