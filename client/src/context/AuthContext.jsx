import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  fetchCurrentUser,
  loginAdminWithGoogle as loginAdminGoogleApi,
  loginUser,
  logoutUser,
  registerCustomer
} from '../services/authService.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState(null);

  const refreshUser = useCallback(async () => {
    try {
      const data = await fetchCurrentUser();
      setUser(data?.user ?? null);
      setSessionError(null);
      return data?.user ?? null;
    } catch (err) {
      setUser(null);
      if (err.status && err.status !== 401) {
        setSessionError(err.message || 'Failed to verify session');
      } else {
        setSessionError(null);
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchCurrentUser()
      .then((data) => {
        if (active) {
          setUser(data?.user ?? null);
          setSessionError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setUser(null);
          setSessionError(err.status && err.status !== 401 ? err.message || 'Failed to verify session' : null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (credentials) => {
    const data = await loginUser(credentials);
    setUser(data.user);
    setSessionError(null);
    return data.user;
  }, []);

  const loginAdminWithGoogle = useCallback(async (credential) => {
    const data = await loginAdminGoogleApi(credential);
    setUser(data.user);
    setSessionError(null);
    return data.user;
  }, []);

  const register = useCallback(async (details) => {
    const data = await registerCustomer(details);
    setUser(data.user);
    setSessionError(null);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutUser();
    } finally {
      setUser(null);
      setSessionError(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      sessionError,
      isAuthenticated: Boolean(user),
      login,
      loginAdminWithGoogle,
      register,
      logout,
      refreshUser
    }),
    [user, loading, sessionError, login, loginAdminWithGoogle, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
