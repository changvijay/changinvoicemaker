import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

type AuthState = {
  user: string | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
};

/** Checks the session on load; shows `fallback` (the login screen) until the user is logged in. */
export const AuthProvider = ({ children, fallback }: { children: React.ReactNode; fallback: React.ReactNode }) => {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    api.me().then((u) => setUser(u.username)).catch(() => setUser(null)).finally(() => setChecking(false));
    const onLogout = () => {
      setUser(null);
      queryClient.clear();
    };
    window.addEventListener("auth:logout", onLogout);
    return () => window.removeEventListener("auth:logout", onLogout);
  }, [queryClient]);

  const login = useCallback(async (username: string, password: string) => {
    const u = await api.login(username, password);
    queryClient.clear();
    setUser(u.username);
  }, [queryClient]);

  const logout = useCallback(async () => {
    await api.logout().catch(() => undefined);
    queryClient.clear();
    setUser(null);
  }, [queryClient]);

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return <AuthContext.Provider value={{ user, login, logout }}>{user ? children : fallback}</AuthContext.Provider>;
};
