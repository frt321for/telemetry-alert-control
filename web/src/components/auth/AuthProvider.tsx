"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { apiLogin, apiMe, type MeResponse } from "@/lib/api";
import {
  safeJsonParse,
  safeLocalStorageGet,
  safeLocalStorageRemove,
  safeLocalStorageSet,
} from "@/lib/storage";

export type Role = "admin" | "operator" | "viewer" | string;

export type AuthState = {
  token: string;
  role: Role;
  username: string;
};

type AuthContextValue = {
  ready: boolean;
  auth: AuthState | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  hasRole: (...roles: Role[]) => boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const STORAGE_KEY = "iot-auth";

function readStoredAuth(): AuthState | null {
  if (typeof window === "undefined") return null;
  const raw = safeLocalStorageGet(STORAGE_KEY);
  return safeJsonParse<AuthState>(raw);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [auth, setAuth] = useState<AuthState | null>(() => readStoredAuth());

  const logout = useCallback(() => {
    setAuth(null);
    safeLocalStorageRemove(STORAGE_KEY);
  }, []);

  const applyMe = useCallback(
    (me: MeResponse, token: string) => {
      const next: AuthState = { token, role: me.role, username: me.username };
      setAuth(next);
      safeLocalStorageSet(STORAGE_KEY, JSON.stringify(next));
    },
    [setAuth],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const stored = readStoredAuth();
      if (!stored?.token) {
        if (!cancelled) setReady(true);
        return;
      }
      try {
        const me = await apiMe(stored.token);
        if (!cancelled) applyMe(me, stored.token);
      } catch {
        if (!cancelled) logout();
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applyMe, logout]);

  const login = useCallback(
    async (username: string, password: string) => {
      const resp = await apiLogin(username, password);
      const me = await apiMe(resp.access_token);
      applyMe(me, resp.access_token);
    },
    [applyMe],
  );

  const hasRole = useCallback(
    (...roles: Role[]) => {
      if (!auth) return false;
      return roles.includes(auth.role);
    },
    [auth],
  );

  const value = useMemo(
    () => ({ ready, auth, login, logout, hasRole }),
    [ready, auth, login, logout, hasRole],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

