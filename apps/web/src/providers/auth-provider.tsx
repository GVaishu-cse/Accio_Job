"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  api,
  onAuthInvalidated,
  refreshAccessToken,
  setAccessToken,
} from "@/lib/api-client";
import type { SafeProfile, SafeUserWithProfile } from "@/types/api";

interface AuthContextValue {
  user: SafeUserWithProfile | null;
  profile: SafeProfile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (input: { email: string; password: string }) => Promise<SafeUserWithProfile>;
  register: (input: {
    fullName: string;
    email: string;
    password: string;
    phoneNumber?: string | null;
  }) => Promise<SafeUserWithProfile>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<SafeUserWithProfile | null>;
  setProfile: (profile: SafeProfile) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SafeUserWithProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const hydrate = useCallback(async () => {
    try {
      const token = await refreshAccessToken();
      if (!token) {
        setUser(null);
        return;
      }
      const me = await api.auth.me();
      setUser(me);
    } catch {
      setAccessToken(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    onAuthInvalidated(() => {
      setUser(null);
    });
    void hydrate();
    return () => {
      onAuthInvalidated(null);
    };
  }, [hydrate]);

  const login = useCallback(async (input: { email: string; password: string }) => {
    const res = await api.auth.login(input);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(
    async (input: {
      fullName: string;
      email: string;
      password: string;
      phoneNumber?: string | null;
    }) => {
      const res = await api.auth.register(input);
      setUser(res.user);
      return res.user;
    },
    [],
  );

  const logout = useCallback(async () => {
    await api.auth.logout();
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const me = await api.auth.me();
      setUser(me);
      return me;
    } catch {
      return null;
    }
  }, []);

  const setProfile = useCallback((profile: SafeProfile) => {
    setUser((prev) => (prev ? { ...prev, profile } : prev));
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile: user?.profile ?? null,
      isLoading,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
      refreshUser,
      setProfile,
    }),
    [user, isLoading, login, register, logout, refreshUser, setProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
