"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://127.0.0.1:8000";

interface User {
  id: string;
  email: string;
}

interface AuthState {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);
const TOKEN_KEY = "ragview_access_token";
const USER_KEY = "ragview_user";

export function getStoredToken(): string | null {
  return window.localStorage.getItem(TOKEN_KEY);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const savedUser = window.localStorage.getItem(USER_KEY);
    const restore = window.setTimeout(() => {
      if (getStoredToken() && savedUser) {
        setUser(JSON.parse(savedUser) as User);
      }
      setLoading(false);
    }, 0);
    return () => window.clearTimeout(restore);
  }, []);

  async function authenticate(
    path: "/auth/login" | "/auth/signup",
    email: string,
    password: string,
  ) {
    const response = await fetch(`${BACKEND_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      return body?.detail ?? "Authentication failed";
    }

    window.localStorage.setItem(TOKEN_KEY, body.access_token);
    window.localStorage.setItem(USER_KEY, JSON.stringify(body.user));
    setUser(body.user);
    return null;
  }

  async function signIn(email: string, password: string) {
    return authenticate("/auth/login", email, password);
  }

  async function signUp(email: string, password: string) {
    return authenticate("/auth/signup", email, password);
  }

  async function signOut() {
    window.localStorage.removeItem(TOKEN_KEY);
    window.localStorage.removeItem(USER_KEY);
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{ user, loading, signIn, signUp, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}
