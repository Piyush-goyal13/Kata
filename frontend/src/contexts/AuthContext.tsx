import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from 'react';
import type { ReactNode } from 'react';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

// --- Types ---

interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  iat?: number;
  exp?: number;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: string;
  preferredCity: string | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  loading: boolean;
  login: (email: string, password: string) => Promise<string>;
  register: (email: string, password: string, name: string) => Promise<void>;
  logout: () => void;
  updatePreferredCity: (city: string) => Promise<void>;
}

// --- JWT helpers ---

function decodeJwtPayload(token: string): JwtPayload {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid JWT format');
  }
  // Base64url → Base64 → decode
  const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
  const json = atob(base64);
  return JSON.parse(json) as JwtPayload;
}

function userFromPayload(payload: JwtPayload): AuthUser {
  return {
    id: payload.sub,
    email: payload.email,
    name: '',
    role: payload.role,
    preferredCity: null,
  };
}

function isTokenExpired(payload: JwtPayload): boolean {
  if (!payload.exp) return false;
  return Date.now() >= payload.exp * 1000;
}

// --- Context ---

const AuthContext = createContext<AuthContextValue | null>(null);

const TOKEN_KEY = 'auth_token';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Restore session from localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem(TOKEN_KEY);
    if (stored) {
      try {
        const payload = decodeJwtPayload(stored);
        if (isTokenExpired(payload)) {
          localStorage.removeItem(TOKEN_KEY);
        } else {
          setToken(stored);
          setUser(userFromPayload(payload));
        }
      } catch {
        localStorage.removeItem(TOKEN_KEY);
      }
    }
    setLoading(false);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await axios.post<{ accessToken: string }>(
      `${API_URL}/api/auth/login`,
      { email, password },
    );
    const jwt = res.data.accessToken;
    const payload = decodeJwtPayload(jwt);

    localStorage.setItem(TOKEN_KEY, jwt);
    setToken(jwt);
    setUser(userFromPayload(payload));
    return payload.role as string;
  }, []);

  const register = useCallback(
    async (email: string, password: string, name: string) => {
      await axios.post(`${API_URL}/api/auth/register`, {
        email,
        password,
        name,
      });
    },
    [],
  );

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const updatePreferredCity = useCallback(
    async (city: string) => {
      const res = await axios.patch<{ preferredCity: string | null }>(
        `${API_URL}/api/auth/profile`,
        { preferredCity: city },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      setUser((prev) =>
        prev ? { ...prev, preferredCity: res.data.preferredCity } : prev,
      );
    },
    [token],
  );

  const isAuthenticated = user !== null && token !== null;
  const isAdmin = user?.role === 'ADMIN';

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated,
        isAdmin,
        loading,
        login,
        register,
        logout,
        updatePreferredCity,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
