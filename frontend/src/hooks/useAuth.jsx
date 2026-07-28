import { createContext, useContext, useEffect, useState } from "react";
import api from "../lib/api";

const AuthContext = createContext(null);

const DEMO_ACCOUNTS = {
  owner: { email: "owner@abhishekpaints.com", password: "demo1234" },
  manager: { email: "owner@abhishekpaints.com", password: "demo1234" },
  demo: { email: "owner@godavariorganic.com", password: "demo1234" },
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const stored = localStorage.getItem("gnanova_user");
    return stored ? JSON.parse(stored) : null;
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("gnanova_token");
    if (token && !user) {
      api
        .get("/auth/me")
        .then((res) => setUser(res.data))
        .catch(() => {
          localStorage.removeItem("gnanova_token");
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function login(email, password) {
    setLoading(true);
    try {
      const res = await api.post("/auth/login", { email, password });
      localStorage.setItem("gnanova_token", res.data.access_token);
      localStorage.setItem("gnanova_user", JSON.stringify(res.data.user));
      setUser(res.data.user);
      return res.data.user;
    } finally {
      setLoading(false);
    }
  }

  async function loginDemo(kind) {
    const account = DEMO_ACCOUNTS[kind] || DEMO_ACCOUNTS.demo;
    return login(account.email, account.password);
  }

  function logout() {
    localStorage.removeItem("gnanova_token");
    localStorage.removeItem("gnanova_user");
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, loginDemo, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
