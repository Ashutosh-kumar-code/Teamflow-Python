import { createContext, ReactNode, useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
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

/** Shows the login screen until there is a signed-in user. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(Boolean(tokens.access));

  const navigate = useNavigate();

  const loadUser = () => api<User>("/auth/me").then(setUser);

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
  if (!user) return <AuthPage onSignedIn={loadUser} />;

  const logout = () => {
    tokens.clear();
    setUser(null);
    navigate("/"); // don't leave the next person on this user's page
  };
  return <AuthContext.Provider value={{ user, logout }}>{children}</AuthContext.Provider>;
}
