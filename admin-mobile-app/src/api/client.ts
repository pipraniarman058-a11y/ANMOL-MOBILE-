import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { AdminUser } from '../types';

export const API_BASE_URL =
  Platform.OS === 'web'
    ? 'http://localhost:5000'
    : process.env.EXPO_PUBLIC_API_URL || 'http://10.204.244.171:5000';

const ACCESS_KEY = 'anmol_admin_app_access';
const REFRESH_KEY = 'anmol_admin_app_refresh';
const USER_KEY = 'anmol_admin_app_user';

export interface AdminSession {
  accessToken: string | null;
  refreshToken: string | null;
  admin: AdminUser | null;
}

const memoryCache = new Map<string, { data: unknown; ts: number }>();
let cachedSession: AdminSession | null = null;
let refreshPromise: Promise<string | null> | null = null;
const inflightGet = new Map<string, Promise<unknown>>();

export function getMemoryCache<T>(key: string, maxAgeMs = 120_000): T | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > maxAgeMs) return null;
  return entry.data as T;
}

export function setMemoryCache<T>(key: string, data: T): void {
  memoryCache.set(key, { data, ts: Date.now() });
}

export function clearMemoryCache(): void {
  memoryCache.clear();
  inflightGet.clear();
}

export function resolveRawImageUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  return `${API_BASE_URL}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

export function resolveImageUrl(url?: string, width = 480): string | undefined {
  const resolved = resolveRawImageUrl(url);
  if (!resolved) return undefined;
  if (resolved.includes('res.cloudinary.com/') && resolved.includes('/image/upload/')) {
    return resolved.replace('/image/upload/', `/image/upload/f_auto,q_auto:good,w_${width},c_limit/`);
  }
  return resolved;
}

export async function getAdminSession(): Promise<AdminSession> {
  if (cachedSession !== null) {
    return cachedSession;
  }
  const [accessToken, refreshToken, userRaw] = await Promise.all([
    SecureStore.getItemAsync(ACCESS_KEY),
    SecureStore.getItemAsync(REFRESH_KEY),
    SecureStore.getItemAsync(USER_KEY),
  ]);
  let admin: AdminUser | null = null;
  if (userRaw) {
    try {
      admin = JSON.parse(userRaw) as AdminUser;
    } catch {
      admin = null;
    }
  }
  cachedSession = { accessToken, refreshToken, admin };
  return cachedSession;
}

export async function saveAdminSession(
  accessToken: string,
  refreshToken: string,
  admin?: AdminUser | null
): Promise<void> {
  const nextAdmin = admin !== undefined ? admin : cachedSession?.admin ?? null;
  cachedSession = { accessToken, refreshToken, admin: nextAdmin };
  const ops: Array<Promise<void>> = [
    SecureStore.setItemAsync(ACCESS_KEY, accessToken),
    SecureStore.setItemAsync(REFRESH_KEY, refreshToken),
  ];
  if (admin) {
    ops.push(SecureStore.setItemAsync(USER_KEY, JSON.stringify(admin)));
  }
  await Promise.all(ops);
}

export async function clearAdminSession(): Promise<void> {
  cachedSession = { accessToken: null, refreshToken: null, admin: null };
  clearMemoryCache();
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_KEY),
    SecureStore.deleteItemAsync(REFRESH_KEY),
    SecureStore.deleteItemAsync(USER_KEY),
  ]);
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function refreshAdminToken(): Promise<string | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    const { refreshToken } = await getAdminSession();
    if (!refreshToken) return null;

    try {
      const res = await fetchWithTimeout(
        `${API_BASE_URL}/api/auth/refresh`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        },
        12_000
      );

      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          await clearAdminSession();
        }
        return null;
      }

      const json = await res.json();
      if (json?.data?.accessToken && json?.data?.refreshToken) {
        await saveAdminSession(json.data.accessToken, json.data.refreshToken);
        return json.data.accessToken as string;
      }
      return null;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function executeApiRequest<T = unknown>(
  path: string,
  options: RequestInit = {},
  retry = true,
  networkRetry = true
): Promise<T> {
  const { accessToken } = await getAdminSession();
  const method = (options.method || 'GET').toUpperCase();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const timeoutMs = isFormData || method !== 'GET' ? 25_000 : 12_000;

  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers as Record<string, string> | undefined),
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  let res: Response;
  try {
    res = await fetchWithTimeout(
      `${API_BASE_URL}${path}`,
      { ...options, headers },
      timeoutMs
    );
  } catch (err) {
    if (method === 'GET' && networkRetry) {
      await new Promise((r) => setTimeout(r, 400));
      return executeApiRequest<T>(path, options, retry, false);
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Request timed out. Please check your connection and try again.');
    }
    throw err;
  }

  if (res.status === 401 && retry) {
    const fresh = await refreshAdminToken();
    if (fresh) {
      return executeApiRequest<T>(path, options, false, networkRetry);
    }
    const latest = await getAdminSession();
    if (latest.accessToken && latest.accessToken !== accessToken) {
      return executeApiRequest<T>(path, options, false, networkRetry);
    }
  }

  if (method === 'GET' && (res.status === 502 || res.status === 503 || res.status === 504) && networkRetry) {
    await new Promise((r) => setTimeout(r, 400));
    return executeApiRequest<T>(path, options, retry, false);
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.success) {
    throw new Error(json?.error?.message || `Request failed (${res.status})`);
  }

  return json.data as T;
}

export async function apiRequest<T = unknown>(
  path: string,
  options: RequestInit = {},
  retry = true
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  if (method === 'GET' && !options.signal) {
    const existing = inflightGet.get(path);
    if (existing) {
      return existing as Promise<T>;
    }
    const promise = executeApiRequest<T>(path, options, retry).finally(() => {
      inflightGet.delete(path);
    });
    inflightGet.set(path, promise);
    return promise;
  }

  return executeApiRequest<T>(path, options, retry);
}
