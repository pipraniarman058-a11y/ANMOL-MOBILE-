import React, { createContext, useContext, useState } from 'react';
import {
  ApiError,
  apiRequest,
  clearCachedJson,
  clearTokens,
  getCachedJson,
  getTokens,
  saveTokens,
  setCachedJson,
} from '../api/client';
import { Retailer } from '../types';

export interface SupportInfo {
  businessName: string;
  phone: string;
  whatsapp: string;
  email: string;
  hours: string;
}

interface CachedProfile {
  retailer: Retailer;
  support?: SupportInfo;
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
      await setCachedJson('retailer_profile', data);
      return data.retailer;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await clearTokens();
        await clearCachedJson('retailer_profile');
        setRetailer(null);
      }
      return null;
    }
  }

  async function bootstrapSession() {
    const [{ accessToken, refreshToken }, cached] = await Promise.all([
      getTokens(),
      getCachedJson<CachedProfile>('retailer_profile'),
    ]);

    if (!accessToken && !refreshToken) {
      setBootstrapped(true);
      return;
    }

    // Instant startup: render cached retailer immediately while revalidating in background
    if (cached?.retailer) {
      setRetailer(cached.retailer);
      if (cached.support) setSupport(cached.support);
      setBootstrapped(true);
      void refreshProfile();
      return;
    }

    const profile = await refreshProfile();
    if (!profile && !accessToken) {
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
    await setCachedJson('retailer_profile', { retailer: ret });
    void refreshProfile();
  }

  async function logout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore network failure during logout
    }
    await Promise.all([
      clearTokens(),
      clearCachedJson('retailer_profile'),
      clearCachedJson('home_data'),
      clearCachedJson('categories_data'),
    ]);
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
