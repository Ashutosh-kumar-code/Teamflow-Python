import { createContext, ReactNode, useContext, useEffect, useRef, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { api, SESSION_EXPIRED, tokens } from "./api";
import AuthPage from "./pages/AuthPage";
import type { User } from "./types";

interface Auth {
  user: User;
  logout: () => void;
}

const AuthContext = createContext<Auth | null>(null);

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth must be used inside AuthProvider");
  return auth;
}

/** Sends anyone without a valid session to /login, then back to where they were. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(Boolean(tokens.access));

  const location = useLocation();
  // After an explicit logout, don't send the next person to this user's page.
  const loggedOut = useRef(false);

  const loadUser = () =>
    api<User>("/auth/me").then((me) => {
      loggedOut.current = false;
      setUser(me);
    });

  useEffect(() => {
    const expired = () => setUser(null);
    window.addEventListener(SESSION_EXPIRED, expired);
    if (tokens.access) {
      loadUser()
        .catch(() => {})
        .finally(() => setChecking(false));
    }
    return () => window.removeEventListener(SESSION_EXPIRED, expired);
  }, []);

  if (checking) return <p className="muted center">Loading…</p>;
  const onLoginPage = location.pathname === "/login";
  const from = (location.state as { from?: string } | null)?.from;

  if (!user) {
    if (onLoginPage) return <AuthPage onSignedIn={loadUser} />;
    const back = loggedOut.current ? undefined : location.pathname + location.search;
    return <Navigate to="/login" replace state={{ from: back }} />;
  }
  if (onLoginPage) return <Navigate to={from ?? "/"} replace />;

  const logout = () => {
    loggedOut.current = true;
    tokens.clear();
    setUser(null);
  };
  return <AuthContext.Provider value={{ user, logout }}>{children}</AuthContext.Provider>;
}
