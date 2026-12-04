import React, { createContext, useContext, useState } from 'react';
import {
  apiRequest,
  clearStoredSession,
  getStoredAdmin,
  getStoredTokens,
  setStoredSession,
} from '../api/client';
import { AdminUser } from '../types';

interface AuthContextValue {
  admin: AdminUser | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [admin, setAdmin] = useState<AdminUser | null>(() => {
    const { accessToken } = getStoredTokens();
    return accessToken ? getStoredAdmin() : null;
  });

  async function login(email: string, password: string) {
    const data = await apiRequest<{
      accessToken: string;
      refreshToken: string;
      admin: AdminUser;
    }>('/api/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setStoredSession(data.accessToken, data.refreshToken, data.admin);
    setAdmin(data.admin);
  }

  async function logout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore logout network errors
    }
    clearStoredSession();
    setAdmin(null);
  }

  return (
    <AuthContext.Provider value={{ admin, isAuthenticated: Boolean(admin), login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
