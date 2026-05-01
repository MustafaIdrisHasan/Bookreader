"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { API_BASE, checkApiReachable, getDisplayedApiBase } from "@/lib/api";

export type BackendCheckState = "pending" | "ok" | "offline";

type BackendStatusValue = {
  status: BackendCheckState;
  apiBase: string;
  /** Single manual re-check after starting the server (not a loop). */
  recheck: () => void;
};

const BackendStatusContext = createContext<BackendStatusValue | null>(null);

/**
 * Runs one GET / health check on mount. Use `recheck()` for a one-off retry (no polling).
 */
export function BackendStatusProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<BackendCheckState>("pending");
  const [apiBase, setApiBase] = useState(API_BASE);

  useEffect(() => {
    let cancelled = false;
    void checkApiReachable().then((ok) => {
      if (!cancelled) {
        setStatus(ok ? "ok" : "offline");
        setApiBase(getDisplayedApiBase());
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const recheck = useCallback(() => {
    setStatus("pending");
    void checkApiReachable().then((ok) => {
      setStatus(ok ? "ok" : "offline");
      setApiBase(getDisplayedApiBase());
    });
  }, []);

  const value = useMemo(() => ({ status, apiBase, recheck }), [status, apiBase, recheck]);

  return <BackendStatusContext.Provider value={value}>{children}</BackendStatusContext.Provider>;
}

export function useBackendStatus(): BackendStatusValue {
  const ctx = useContext(BackendStatusContext);
  if (!ctx) {
    return { status: "pending" as const, apiBase: getDisplayedApiBase(), recheck: () => {} };
  }
  return ctx;
}

export function isLikelyConnectivityError(message: string): boolean {
  return /cannot reach backend|ensure the server is running|failed to fetch|network|timed out/i.test(message);
}
