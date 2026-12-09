import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  backendMode,
  getSessionUser,
  loginUser,
  logoutUser,
  registerUser,
} from '@/services/api';
import { supabase } from '@/lib/supabase';
import type { BackendMode, UserProfile } from '@/types/finance';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  passwordRecovery: boolean;
  clearPasswordRecovery: () => void;
  backendMode: BackendMode;
  login: (email: string, password: string) => Promise<void>;
  register: (params: { email: string; password: string; fullName: string }) => Promise<{
    requiresEmailConfirmation: boolean;
  }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [passwordRecovery, setPasswordRecovery] = useState(false);

  const clearPasswordRecovery = () => setPasswordRecovery(false);

  const refreshUser = async () => {
    try {
      const profile = await getSessionUser();
      setUser(profile);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();

    if (supabase) {
      const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'PASSWORD_RECOVERY') {
          setPasswordRecovery(true);
        }
        if (!session?.user) {
          setUser(null);
          return;
        }
        const metaName = (session.user.user_metadata?.full_name as string | undefined) || '';
        setUser({
          id: session.user.id,
          email: session.user.email || '',
          fullName: metaName || (session.user.email?.split('@')[0] ?? 'User'),
        });
      });
      return () => {
        subscription.subscription.unsubscribe();
      };
    }
  }, []);

  const login = async (email: string, password: string) => {
    const profile = await loginUser({ email, password });
    setUser(profile);
  };

  const register = async (params: { email: string; password: string; fullName: string }) => {
    const result = await registerUser(params);
    if (result.user) setUser(result.user);
    return { requiresEmailConfirmation: result.requiresEmailConfirmation };
  };

  const logout = async () => {
    await logoutUser();
    setPasswordRecovery(false);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        passwordRecovery,
        clearPasswordRecovery,
        backendMode,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
