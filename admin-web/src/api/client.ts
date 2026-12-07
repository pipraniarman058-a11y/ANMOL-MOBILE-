const API_BASE = import.meta.env.VITE_API_URL || '';

export function resolveRawImageUrl(url?: string): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  return `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
}

export function resolveImageUrl(url?: string, width = 480): string | undefined {
  const full = resolveRawImageUrl(url);
  if (!full) return undefined;
  if (
    full.includes('res.cloudinary.com/') &&
    full.includes('/upload/') &&
    !full.includes('/upload/f_') &&
    !full.includes('/upload/w_') &&
    !full.includes('/upload/c_')
  ) {
    return full.replace('/upload/', `/upload/f_auto,q_auto:good,w_${width},c_limit/`);
  }
  return full;
}

const ACCESS_KEY = 'anmol_admin_access_token';
const REFRESH_KEY = 'anmol_admin_refresh_token';
const ADMIN_KEY = 'anmol_admin_user';
const CACHE_PREFIX = 'anmol_admin_cache_';

const inflightGet = new Map<string, Promise<unknown>>();
let refreshPromise: Promise<string | null> | null = null;

export function getAdminCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${key}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function setAdminCache(key: string, data: unknown): void {
  try {
    localStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export function clearAdminCache(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

export function getStoredTokens() {
  return {
    accessToken: localStorage.getItem(ACCESS_KEY),
    refreshToken: localStorage.getItem(REFRESH_KEY),
  };
}

export function setStoredSession(accessToken: string, refreshToken: string, admin?: unknown) {
  localStorage.setItem(ACCESS_KEY, accessToken);
  localStorage.setItem(REFRESH_KEY, refreshToken);
  if (admin) localStorage.setItem(ADMIN_KEY, JSON.stringify(admin));
}

export function clearStoredSession() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(ADMIN_KEY);
  clearAdminCache();
}

export function getStoredAdmin() {
  const raw = localStorage.getItem(ADMIN_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    const { refreshToken } = getStoredTokens();
    if (!refreshToken) return null;

    try {
      const res = await fetch(`${API_BASE}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          clearStoredSession();
        }
        return null;
      }

      const json = await res.json();
      if (json?.data?.accessToken && json?.data?.refreshToken) {
        setStoredSession(json.data.accessToken, json.data.refreshToken);
        return json.data.accessToken as string;
      }
      return null;
    } catch {
      return null;
    }
  })().finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

export async function apiRequest<T = unknown>(
  path: string,
  options: RequestInit = {},
  retry = true
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const isGet = method === 'GET' && !options.body;

  if (isGet && retry && inflightGet.has(path)) {
    return inflightGet.get(path) as Promise<T>;
  }

  const run = async (attempt: number): Promise<T> => {
    const { accessToken } = getStoredTokens();
    const isFormData = options.body instanceof FormData;

    const headers: Record<string, string> = {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers as Record<string, string> | undefined),
    };

    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }

    const controller = new AbortController();
    const timeoutMs = isGet ? 12000 : 25000;
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);

    let res: Response;
    try {
      res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers,
        signal: options.signal || controller.signal,
      });
    } catch (err) {
      window.clearTimeout(timer);
      if (isGet && attempt < 2) {
        await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
        return run(attempt + 1);
      }
      if ((err as { name?: string })?.name === 'AbortError') {
        throw new Error('Request timed out. Check connection and try again.');
      }
      throw new Error('Network unavailable. Check your internet connection.');
    }
    window.clearTimeout(timer);

    if (res.status === 401 && retry) {
      const newAccess = await refreshAccessToken();
      if (newAccess) {
        return apiRequest<T>(path, options, false);
      }
    }

    if (isGet && res.status >= 502 && res.status <= 504 && attempt < 2) {
      await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
      return run(attempt + 1);
    }

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      const baseMsg = json?.error?.message || `Request failed (${res.status})`;
      const details = json?.error?.details;
      if (details && typeof details === 'object' && !baseMsg.includes(':')) {
        const detailText = Object.entries(details as Record<string, string[] | undefined>)
          .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : String(v)}`)
          .join(' | ');
        if (detailText) throw new Error(`${baseMsg} (${detailText})`);
      }
      throw new Error(baseMsg);
    }

    return json.data as T;
  };

  if (!isGet) return run(0);

  const p = run(0).finally(() => inflightGet.delete(path));
  inflightGet.set(path, p);
  return p;
}

export async function downloadAdminOrderPdf(orderId: string, orderNumber: string): Promise<void> {
  const { accessToken } = getStoredTokens();
  const res = await fetch(`${API_BASE}/api/admin/orders/${orderId}/pdf`, {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
  });
  if (!res.ok) {
    throw new Error('Could not generate Order History PDF');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `ANMOL-MOBILE-Order-${orderNumber.replace(/[^a-zA-Z0-9_-]/g, '')}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
