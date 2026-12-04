import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export const API_BASE_URL =
  Platform.OS === 'web'
    ? 'http://localhost:5000'
    : process.env.EXPO_PUBLIC_API_URL || 'http://10.204.244.171:5000';

export function resolveImageUrl(url?: string): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  return `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
}

const ACCESS_KEY = 'anmol_admin_app_access';
const REFRESH_KEY = 'anmol_admin_app_refresh';
const USER_KEY = 'anmol_admin_app_user';

export async function getAdminSession() {
  const [accessToken, refreshToken, userRaw] = await Promise.all([
    SecureStore.getItemAsync(ACCESS_KEY),
    SecureStore.getItemAsync(REFRESH_KEY),
    SecureStore.getItemAsync(USER_KEY),
  ]);
  return {
    accessToken,
    refreshToken,
    admin: userRaw ? JSON.parse(userRaw) : null,
  };
}

export async function saveAdminSession(
  accessToken: string,
  refreshToken: string,
  admin?: unknown
) {
  const ops: Array<Promise<void>> = [
    SecureStore.setItemAsync(ACCESS_KEY, accessToken),
    SecureStore.setItemAsync(REFRESH_KEY, refreshToken),
  ];
  if (admin) {
    ops.push(SecureStore.setItemAsync(USER_KEY, JSON.stringify(admin)));
  }
  await Promise.all(ops);
}

export async function clearAdminSession() {
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_KEY),
    SecureStore.deleteItemAsync(REFRESH_KEY),
    SecureStore.deleteItemAsync(USER_KEY),
  ]);
}

async function refreshAdminToken(): Promise<string | null> {
  const { refreshToken } = await getAdminSession();
  if (!refreshToken) return null;

  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) {
      await clearAdminSession();
      return null;
    }
    const json = await res.json();
    if (json?.data?.accessToken && json?.data?.refreshToken) {
      await saveAdminSession(json.data.accessToken, json.data.refreshToken);
      return json.data.accessToken;
    }
    return null;
  } catch {
    return null;
  }
}

export async function apiRequest<T = unknown>(
  path: string,
  options: RequestInit = {},
  retry = true
): Promise<T> {
  const { accessToken } = await getAdminSession();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers as Record<string, string> | undefined),
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && retry) {
    const fresh = await refreshAdminToken();
    if (fresh) {
      return apiRequest<T>(path, options, false);
    }
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.success) {
    throw new Error(json?.error?.message || `Request failed (${res.status})`);
  }

  return json.data as T;
}
