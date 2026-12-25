import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { api, setAuthToken, type PublicUser } from '../services/api';

export interface ToastItem {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface AuthContextValue {
  user: PublicUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isMember: boolean;
  isStaff: boolean;
  isAdmin: boolean;
  toasts: ToastItem[];
  toast: (text: string, type?: ToastItem['type']) => void;
  dismissToast: (id: number) => void;
  login: (email: string, password: string) => Promise<PublicUser>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    enrollLoyalty?: boolean;
  }) => Promise<PublicUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUserDirect: (u: PublicUser, newToken?: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [token, setTokenState] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback((text: string, type: ToastItem['type'] = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const setUserDirect = useCallback((u: PublicUser, newToken?: string) => {
    setUser(u);
    if (newToken) {
      setTokenState(newToken);
      setAuthToken(newToken);
    }
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<PublicUser> => {
    const { data } = await api.post('/auth/login', { email, password });
    setAuthToken(data.token);
    setTokenState(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      phone?: string;
      enrollLoyalty?: boolean;
    }): Promise<PublicUser> => {
      const { data } = await api.post('/auth/register', payload);
      setAuthToken(data.token);
      setTokenState(data.token);
      setUser(data.user);
      return data.user;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      if (token) await api.post('/auth/logout');
    } catch {
      // ignore network error on logout
    }
    setAuthToken(null);
    setTokenState(null);
    setUser(null);
  }, [token]);

  const refreshUser = useCallback(async () => {
    if (!token) return;
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
    } catch {
      // keep state
    }
  }, [token]);

  const isMember = Boolean(user && user.role !== 'guest');
  const isStaff = Boolean(
    user && ['staff', 'revenue_manager', 'loyalty_admin', 'property_admin'].includes(user.role)
  );
  const isAdmin = Boolean(
    user && ['revenue_manager', 'loyalty_admin', 'property_admin'].includes(user.role)
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(user),
        isMember,
        isStaff,
        isAdmin,
        toasts,
        toast,
        dismissToast,
        login,
        register,
        logout,
        refreshUser,
        setUserDirect,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
