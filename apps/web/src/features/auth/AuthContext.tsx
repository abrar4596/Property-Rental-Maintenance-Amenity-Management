import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { UserDto } from '@property-ops/shared';
import { apiFetch } from '../../api/client.js';

interface AuthContextValue {
  user: UserDto | null;
  loading: boolean;
  setUser: (user: UserDto | null) => void;
  refreshMe: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setAuthUser] = useState<UserDto | null>(null);
  const [loading, setLoading] = useState(true);
  const userUpdateVersion = useRef(0);

  const setUser = useCallback((nextUser: UserDto | null) => {
    userUpdateVersion.current += 1;
    setAuthUser(nextUser);
    setLoading(false);
  }, []);

  const refreshMe = useCallback(async () => {
    const requestVersion = userUpdateVersion.current;
    try {
      const res = await apiFetch<{ data: { user: UserDto } }>('/auth/me');
      if (requestVersion === userUpdateVersion.current) {
        setAuthUser(res.data.user);
      }
    } catch {
      if (requestVersion === userUpdateVersion.current) {
        setAuthUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
    }
  }, [setUser]);

  return (
    <AuthContext.Provider value={{ user, loading, setUser, refreshMe, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
