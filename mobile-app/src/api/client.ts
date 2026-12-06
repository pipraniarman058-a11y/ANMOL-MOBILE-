import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as FileSystem from 'expo-file-system';

export const API_BASE_URL =
  Platform.OS === 'web'
    ? 'http://localhost:5000'
    : process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:5000';

const ACCESS_TOKEN_KEY = 'anmol_retailer_access_token';
const REFRESH_TOKEN_KEY = 'anmol_retailer_refresh_token';

const memoryCache = new Map<string, unknown>();
const inflightGetRequests = new Map<string, Promise<unknown>>();
let refreshPromise: Promise<string | null> | null = null;

function cacheFileUri(key: string) {
  const safe = key.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${FileSystem.documentDirectory || ''}anmol_cache_${safe}.json`;
}

export async function getCachedJson<T>(key: string): Promise<T | null> {
  if (memoryCache.has(key)) {
    return memoryCache.get(key) as T;
  }
  try {
    let raw: string | null = null;
    if (Platform.OS === 'web') {
      raw = typeof window !== 'undefined' ? window.localStorage.getItem(`anmol_${key}`) : null;
    } else if (FileSystem.documentDirectory) {
      const uri = cacheFileUri(key);
      const info = await FileSystem.getInfoAsync(uri);
      if (info.exists) {
        raw = await FileSystem.readAsStringAsync(uri);
      }
    }
    if (!raw) return null;
    const parsed = JSON.parse(raw) as T;
    memoryCache.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

export async function setCachedJson(key: string, value: unknown): Promise<void> {
  memoryCache.set(key, value);
  try {
    const raw = JSON.stringify(value);
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') window.localStorage.setItem(`anmol_${key}`, raw);
    } else if (FileSystem.documentDirectory) {
      await FileSystem.writeAsStringAsync(cacheFileUri(key), raw);
    }
  } catch {
    // ignore non-critical disk cache write errors
  }
}

export async function clearCachedJson(key: string): Promise<void> {
  memoryCache.delete(key);
  try {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') window.localStorage.removeItem(`anmol_${key}`);
    } else if (FileSystem.documentDirectory) {
      const uri = cacheFileUri(key);
      const info = await FileSystem.getInfoAsync(uri);
      if (info.exists) await FileSystem.deleteAsync(uri, { idempotent: true });
    }
  } catch {
    // ignore
  }
}

export async function getTokens() {
  if (Platform.OS === 'web') {
    return {
      accessToken: typeof window !== 'undefined' ? window.localStorage.getItem(ACCESS_TOKEN_KEY) : null,
      refreshToken: typeof window !== 'undefined' ? window.localStorage.getItem(REFRESH_TOKEN_KEY) : null,
    };
  }
  const [accessToken, refreshToken] = await Promise.all([
    SecureStore.getItemAsync(ACCESS_TOKEN_KEY),
    SecureStore.getItemAsync(REFRESH_TOKEN_KEY),
  ]);
  return { accessToken, refreshToken };
}

export async function saveTokens(accessToken: string, refreshToken: string) {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
      window.localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
    }
    return;
  }
  await Promise.all([
    SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken),
    SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken),
  ]);
}

export async function clearTokens() {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(ACCESS_TOKEN_KEY);
      window.localStorage.removeItem(REFRESH_TOKEN_KEY);
    }
    return;
  }
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
    SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
  ]);
}

export function resolveRawImageUrl(url?: string): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  return `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
}

export function resolveImageUrl(url?: string, width = 600): string | undefined {
  const fullUrl = resolveRawImageUrl(url);
  if (!fullUrl) return undefined;
  if (
    fullUrl.includes('res.cloudinary.com/') &&
    fullUrl.includes('/upload/') &&
    !fullUrl.includes('/upload/f_') &&
    !fullUrl.includes('/upload/w_') &&
    !fullUrl.includes('/upload/c_')
  ) {
    return fullUrl.replace('/upload/', `/upload/f_auto,q_auto:good,w_${width},c_limit/`);
  }
  return fullUrl;
}

async function refreshSession(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    const { refreshToken } = await getTokens();
    if (!refreshToken) return null;

    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          await clearTokens();
        }
        return null;
      }
      const json = await res.json();
      if (json?.data?.accessToken && json?.data?.refreshToken) {
        await saveTokens(json.data.accessToken, json.data.refreshToken);
        return json.data.accessToken;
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

export class ApiError extends Error {
  code?: string;
  status?: number;
  details?: unknown;
  constructor(message: string, status?: number, code?: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function executeWithTimeout(url: string, init: RequestInit, timeoutMs = 15000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function apiRequest<T = unknown>(
  path: string,
  options: RequestInit = {},
  retryAuth = true
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const isGet = method === 'GET';
  const dedupeKey = isGet ? `${method}:${path}` : '';

  if (isGet && inflightGetRequests.has(dedupeKey)) {
    return inflightGetRequests.get(dedupeKey) as Promise<T>;
  }

  const run = async (attempt = 0): Promise<T> => {
    const { accessToken } = await getTokens();
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
    const headers: Record<string, string> = {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers as Record<string, string> | undefined),
    };

    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }

    let res: Response;
    try {
      res = await executeWithTimeout(`${API_BASE_URL}${path}`, { ...options, headers }, isGet ? 12000 : 20000);
    } catch (networkErr) {
      if (isGet && attempt < 2) {
        await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
        return run(attempt + 1);
      }
      throw new ApiError(
        networkErr instanceof Error && networkErr.name === 'AbortError'
          ? 'Request timed out. Check your internet connection.'
          : 'Network unavailable. Please try again.'
      );
    }

    if (res.status === 401 && retryAuth) {
      const fresh = await refreshSession();
      if (fresh) {
        return apiRequest<T>(path, options, false);
      }
    }

    if (isGet && res.status >= 502 && res.status <= 504 && attempt < 2) {
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
      return run(attempt + 1);
    }

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new ApiError(
        json?.error?.message || `Network error (${res.status})`,
        res.status,
        json?.error?.code,
        json?.error?.details
      );
    }

    return json.data as T;
  };

  if (!isGet) {
    return run(0);
  }

  const promise = run(0).finally(() => {
    inflightGetRequests.delete(dedupeKey);
  });
  inflightGetRequests.set(dedupeKey, promise);
  return promise;
}
