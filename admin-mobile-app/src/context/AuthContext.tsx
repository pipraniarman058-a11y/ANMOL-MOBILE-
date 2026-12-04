import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  apiRequest,
  clearAdminSession,
  getAdminSession,
  saveAdminSession,
} from '../api/client';
import { AdminUser } from '../types';

interface AuthContextValue {
  admin: AdminUser | null;
  bootstrapped: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [bootstrapped, setBootstrapped] = useState(false);

  useEffect(() => {
    getAdminSession()
      .then((s) => {
        if (s.accessToken && s.admin) {
          setAdmin(s.admin);
        }
      })
      .finally(() => setBootstrapped(true));
  }, []);

  async function login(email: string, password: string) {
    const data = await apiRequest<{
      accessToken: string;
      refreshToken: string;
      admin: AdminUser;
    }>('/api/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    await saveAdminSession(data.accessToken, data.refreshToken, data.admin);
    setAdmin(data.admin);
  }

  async function logout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore network error on logout
    }
    await clearAdminSession();
    setAdmin(null);
  }

  return (
    <AuthContext.Provider value={{ admin, bootstrapped, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
