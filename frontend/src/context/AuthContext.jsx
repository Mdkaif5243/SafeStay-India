import { createContext, useContext, useState } from "react";
import { authApi } from "../services/api";

const AuthContext = createContext(null);

export function getHomeRouteForRole(role) {
  if (role === "FRRO_ISSUER" || role === "HOTEL_ISSUER") return "/gov";
  if (role === "OFFICER") return "/police";
  if (role === "TOURIST") return "/tourist";
  return "/login";
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem("safestay_token"));
  const [user, setUser] = useState(() => {
    try {
      const raw = localStorage.getItem("safestay_user");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const login = async ({ email, password }) => {
    const data = await authApi.login({ email, password });
    localStorage.setItem("safestay_token", data.token);
    localStorage.setItem("safestay_user", JSON.stringify(data.user));
    setToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem("safestay_token");
    localStorage.removeItem("safestay_user");
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(token && user),
        login,
        logout,
        getHomeRouteForRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
