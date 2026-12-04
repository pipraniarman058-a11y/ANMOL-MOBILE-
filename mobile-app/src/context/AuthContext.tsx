import React, { createContext, useContext, useState } from 'react';
import { apiRequest, clearTokens, getTokens, saveTokens } from '../api/client';
import { Retailer } from '../types';

export interface SupportInfo {
  businessName: string;
  phone: string;
  whatsapp: string;
  email: string;
  hours: string;
}

interface AuthContextValue {
  retailer: Retailer | null;
  support: SupportInfo | null;
  bootstrapped: boolean;
  bootstrapSession: () => Promise<void>;
  setAuthenticatedRetailer: (
    retailer: Retailer,
    accessToken: string,
    refreshToken: string
  ) => Promise<void>;
  refreshProfile: () => Promise<Retailer | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [retailer, setRetailer] = useState<Retailer | null>(null);
  const [support, setSupport] = useState<SupportInfo | null>(null);
  const [bootstrapped, setBootstrapped] = useState(false);

  async function refreshProfile(): Promise<Retailer | null> {
    try {
      const data = await apiRequest<{ retailer: Retailer; support: SupportInfo }>('/api/retailer/me');
      setRetailer(data.retailer);
      setSupport(data.support);
      return data.retailer;
    } catch {
      return null;
    }
  }

  async function bootstrapSession() {
    const { accessToken, refreshToken } = await getTokens();
    if (!accessToken && !refreshToken) {
      setBootstrapped(true);
      return;
    }
    const profile = await refreshProfile();
    if (!profile) {
      await clearTokens();
      setRetailer(null);
    }
    setBootstrapped(true);
  }

  async function setAuthenticatedRetailer(
    ret: Retailer,
    accessToken: string,
    refreshToken: string
  ) {
    await saveTokens(accessToken, refreshToken);
    setRetailer(ret);
    await refreshProfile();
  }

  async function logout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore network failure during logout
    }
    await clearTokens();
    setRetailer(null);
  }

  return (
    <AuthContext.Provider
      value={{
        retailer,
        support,
        bootstrapped,
        bootstrapSession,
        setAuthenticatedRetailer,
        refreshProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
