import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { getMe, logout as logoutApi } from "../api/authApi";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() =>
    localStorage.getItem("crack_ai_token")
  );
  const [user, setUser] = useState(() => {
    const savedUser = localStorage.getItem("crack_ai_user");
    return savedUser ? JSON.parse(savedUser) : null;
  });
  const [initialLoading, setInitialLoading] = useState(Boolean(token));

  const isAuthenticated = Boolean(token && user);

  const saveAuth = ({ token: newToken, user: newUser }) => {
    localStorage.setItem("crack_ai_token", newToken);
    localStorage.setItem("crack_ai_user", JSON.stringify(newUser));

    setToken(newToken);
    setUser(newUser);
  };

  const clearAuth = () => {
    localStorage.removeItem("crack_ai_token");
    localStorage.removeItem("crack_ai_user");

    setToken(null);
    setUser(null);
  };

  const logout = async () => {
    try {
      await logoutApi();
    } catch (error) {
      console.error("Logout failed:", error);
    } finally {
      clearAuth();
    }
  };

  useEffect(() => {
    async function loadMe() {
      if (!token) {
        setInitialLoading(false);
        return;
      }

      try {
        const data = await getMe();

        if (data.success) {
          const fetchedUser = data.data.user;
          localStorage.setItem("crack_ai_user", JSON.stringify(fetchedUser));
          setUser(fetchedUser);
        } else {
          clearAuth();
        }
      } catch (error) {
        console.error("Auth check failed:", error);
        clearAuth();
      } finally {
        setInitialLoading(false);
      }
    }

    loadMe();
  }, [token]);

  const value = useMemo(
    () => ({
      token,
      user,
      isAuthenticated,
      initialLoading,
      saveAuth,
      clearAuth,
      logout,
    }),
    [token, user, isAuthenticated, initialLoading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}