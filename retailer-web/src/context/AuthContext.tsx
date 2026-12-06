import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  ApiError,
  apiRequest,
  clearTokens,
  clearWebCache,
  getStoredTokens,
  getWebCache,
  saveTokens,
  setWebCache,
} from '../api/client';
import { Retailer, SupportInfo } from '../types';

interface AuthContextValue {
  loading: boolean;
  retailer: Retailer | null;
  support: SupportInfo | null;
  isAuthenticated: boolean;
  isApproved: boolean;
  setAuthenticatedRetailer: (retailer: Retailer, accessToken: string, refreshToken: string) => void;
  refreshProfile: () => Promise<Retailer | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const cachedProfile = getWebCache<{ retailer: Retailer; support?: SupportInfo }>('retailer_profile');
  const { accessToken: initialToken } = getStoredTokens();
  const [loading, setLoading] = useState(Boolean(initialToken && !cachedProfile?.retailer));
  const [retailer, setRetailer] = useState<Retailer | null>(
    initialToken ? cachedProfile?.retailer || null : null
  );
  const [support, setSupport] = useState<SupportInfo | null>(cachedProfile?.support || null);

  const refreshProfile = useCallback(async () => {
    const { accessToken } = getStoredTokens();
    if (!accessToken) {
      setRetailer(null);
      return null;
    }
    try {
      const data = await apiRequest<{ retailer: Retailer; support?: SupportInfo }>('/api/retailer/me');
      setRetailer(data.retailer);
      if (data.support) setSupport(data.support);
      setWebCache('retailer_profile', data);
      return data.retailer;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearTokens();
        clearWebCache('retailer_profile');
        setRetailer(null);
      }
      return null;
    }
  }, []);

  useEffect(() => {
    refreshProfile().finally(() => setLoading(false));
  }, [refreshProfile]);

  const setAuthenticatedRetailer = useCallback(
    (nextRetailer: Retailer, accessToken: string, refreshToken: string) => {
      saveTokens(accessToken, refreshToken);
      setRetailer(nextRetailer);
      setWebCache('retailer_profile', { retailer: nextRetailer });
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network failure during logout
    } finally {
      clearTokens();
      clearWebCache('retailer_profile');
      clearWebCache('home_data');
      setRetailer(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        loading,
        retailer,
        support,
        isAuthenticated: Boolean(retailer),
        isApproved: retailer?.status === 'APPROVED',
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
