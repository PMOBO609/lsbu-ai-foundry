// Keeps track of who is signed in, for the whole app.
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, tokenStore } from "./api.js";

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export const HOME_FOR_ROLE = { requester: "/", engineer: "/", admin: "/" };

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = still checking

  useEffect(() => {
    if (!tokenStore.get()) { setUser(null); return; }
    api.get("/auth/me").then(setUser).catch(() => { tokenStore.set(null); setUser(null); });
  }, []);

  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, []);

  const login = useCallback(async (email, password) => {
    const { token, user: u } = await api.post("/auth/login", { email, password });
    tokenStore.set(token);
    setUser(u);
    return u;
  }, []);

  const register = useCallback(async (form) => {
    const { token, user: u } = await api.post("/auth/register", form);
    tokenStore.set(token);
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(() => { tokenStore.set(null); setUser(null); }, []);

  return <AuthContext.Provider value={{ user, login, register, logout }}>{children}</AuthContext.Provider>;
}
