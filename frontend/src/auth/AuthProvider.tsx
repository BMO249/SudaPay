/* Login state for the whole app.

- The token is kept in memory and in sessionStorage (cleared when the tab closes).
- While the user is active, the token is renewed every 5 minutes (server token = 15 min).
- After 9 minutes without any touch, click or key, a warning appears.
  After 10 minutes the user is logged out (requirement NFR9).
- If the server says the session ended, the user is logged out at once. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

import { setSessionExpiredHandler, setToken } from "../api/client";
import { authApi, usersApi } from "../api/endpoints";
import type { TokenOut, User } from "../api/types";
import { forgetDevice, getDevice, saveDevice } from "../lib/device";
import { session } from "../lib/storage";

const TOKEN_KEY = "sp.token";
const ACTIVE_KEY = "sp.lastActive";
export const IDLE_LIMIT_MS = 10 * 60 * 1000;
export const IDLE_WARNING_MS = 9 * 60 * 1000;
const REFRESH_EVERY_MS = 5 * 60 * 1000;
const ACTIVITY_EVENTS = ["pointerdown", "keydown", "touchstart", "wheel", "scroll"] as const;

export type LogoutReason = "user" | "idle" | "expired";
type Status = "loading" | "guest" | "authed";

type Auth = {
  status: Status;
  user: User | null;
  logoutReason: LogoutReason | null;
  idleSecondsLeft: number | null; // shown in the warning; null = no warning
  signIn: (data: TokenOut, remember?: boolean) => void;
  logout: (reason?: LogoutReason) => void;
  stayActive: () => void;
  updateUser: (u: User) => void;
  clearLogoutReason: () => void;
};

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  // no saved token = visitor right away; a saved token is checked with the server first
  const [status, setStatus] = useState<Status>(() => (session.get(TOKEN_KEY) ? "loading" : "guest"));
  const [user, setUser] = useState<User | null>(null);
  const [logoutReason, setLogoutReason] = useState<LogoutReason | null>(null);
  const [idleSecondsLeft, setIdleSecondsLeft] = useState<number | null>(null);
  const lastActivity = useRef(0); // set when the user logs in or the page loads
  const lastRefresh = useRef(0);

  const logout = useCallback((reason: LogoutReason = "user") => {
    setToken(null);
    session.remove(TOKEN_KEY);
    session.remove(ACTIVE_KEY);
    setUser(null);
    setIdleSecondsLeft(null);
    setLogoutReason(reason === "user" ? null : reason);
    if (reason === "user") forgetDevice(); // "log out" really logs out; idle keeps the quick PIN unlock
    setStatus("guest");
  }, []);

  const signIn = useCallback((data: TokenOut, remember = true) => {
    setToken(data.access_token);
    session.set(TOKEN_KEY, data.access_token);
    session.set(ACTIVE_KEY, String(Date.now()));
    lastActivity.current = Date.now();
    lastRefresh.current = Date.now();
    setUser(data.user);
    setLogoutReason(null);
    setStatus("authed");
    // remember this phone: next time the 6-digit PIN is enough
    if (remember) {
      authApi.device()
        .then((d) => saveDevice({ token: d.device_token, name: data.user.full_name, phone: data.user.phone_local }))
        .catch(() => { /* the app still works, only without quick unlock */ });
    } else {
      const d = getDevice();
      if (d) saveDevice({ ...d, name: data.user.full_name });
    }
  }, []);

  // 1. On start: if a token is saved in this tab, check it with the server.
  //    Reloading the page must not reset the 10 minute idle timer.
  useEffect(() => {
    const saved = session.get(TOKEN_KEY);
    if (!saved) return;
    const lastSeen = Number(session.get(ACTIVE_KEY) ?? 0);
    if (Date.now() - lastSeen >= IDLE_LIMIT_MS) {
      logout("idle");
      return;
    }
    lastActivity.current = lastSeen;
    lastRefresh.current = Date.now();
    setToken(saved);
    usersApi.me()
      .then((u) => { setUser(u); setStatus("authed"); })
      .catch(() => logout("expired"));
  }, [logout]);

  // 2. The API client calls this when the server answers 401.
  useEffect(() => {
    setSessionExpiredHandler(() => logout("expired"));
    return () => setSessionExpiredHandler(null);
  }, [logout]);

  // 3. Track activity, warn, log out after 10 minutes, renew the token while active.
  useEffect(() => {
    if (status !== "authed") return;
    let lastSaved = 0;
    const mark = () => {
      const now = Date.now();
      lastActivity.current = now;
      if (now - lastSaved > 5000) { // save at most every 5 s
        lastSaved = now;
        session.set(ACTIVE_KEY, String(now));
      }
    };
    mark();
    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, mark, { passive: true }));

    const timer = window.setInterval(() => {
      const idle = Date.now() - lastActivity.current;
      if (idle >= IDLE_LIMIT_MS) {
        logout("idle");
        return;
      }
      setIdleSecondsLeft(idle >= IDLE_WARNING_MS ? Math.ceil((IDLE_LIMIT_MS - idle) / 1000) : null);

      const activeRecently = idle < 60_000;
      if (activeRecently && Date.now() - lastRefresh.current > REFRESH_EVERY_MS) {
        lastRefresh.current = Date.now();
        authApi.refresh().then((data) => {
          setToken(data.access_token);
          session.set(TOKEN_KEY, data.access_token);
          setUser(data.user);
        }).catch(() => { /* a 401 already logs out through the handler */ });
      }
    }, 1000);

    return () => {
      ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, mark));
      window.clearInterval(timer);
    };
  }, [status, logout]);

  const stayActive = useCallback(() => {
    lastActivity.current = Date.now();
    setIdleSecondsLeft(null);
  }, []);

  const value = useMemo<Auth>(() => ({
    status, user, logoutReason, idleSecondsLeft, signIn, logout, stayActive,
    updateUser: setUser,
    clearLogoutReason: () => setLogoutReason(null),
  }), [status, user, logoutReason, idleSecondsLeft, signIn, logout, stayActive]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): Auth {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
