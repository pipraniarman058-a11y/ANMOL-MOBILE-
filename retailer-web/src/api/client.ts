const API_BASE = import.meta.env.VITE_API_URL || '';

const ACCESS_KEY = 'anmol_retailer_web_access_token';
const REFRESH_KEY = 'anmol_retailer_web_refresh_token';

export function getApiBase() {
  return API_BASE;
}

export function getStoredTokens() {
  return {
    accessToken: localStorage.getItem(ACCESS_KEY),
    refreshToken: localStorage.getItem(REFRESH_KEY),
  };
}

export function saveTokens(accessToken: string, refreshToken: string) {
  localStorage.setItem(ACCESS_KEY, accessToken);
  localStorage.setItem(REFRESH_KEY, refreshToken);
}

export function clearTokens() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

export function resolveRawImageUrl(url?: string): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  return `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
}

export function resolveImageUrl(url?: string, width = 600): string | undefined {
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

export function getWebCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(`anmol_web_${key}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function setWebCache(key: string, data: unknown): void {
  try {
    localStorage.setItem(`anmol_web_${key}`, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export function clearWebCache(key: string): void {
  try {
    localStorage.removeItem(`anmol_web_${key}`);
  } catch {
    // ignore
  }
}

const inflightGet = new Map<string, Promise<unknown>>();
let refreshPromise: Promise<string | null> | null = null;

export class ApiError extends Error {
  status?: number;
  code?: string;
  details?: unknown;

  constructor(message: string, status?: number, code?: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function refreshSession(): Promise<string | null> {
  const { refreshToken } = getStoredTokens();
  if (!refreshToken) return null;

  try {
    const res = await fetch(`${API_BASE}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) {
      clearTokens();
      return null;
    }
    const json = await res.json();
    if (json?.data?.accessToken && json?.data?.refreshToken) {
      saveTokens(json.data.accessToken, json.data.refreshToken);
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
  const method = (options.method || 'GET').toUpperCase();
  const isGet = method === 'GET';

  if (isGet && inflightGet.has(path)) {
    return inflightGet.get(path) as Promise<T>;
  }

  const run = async (attempt = 0): Promise<T> => {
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
    const timer = window.setTimeout(() => controller.abort(), isGet ? 12000 : 20000);
    let res: Response;
    try {
      res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers,
        signal: controller.signal,
      });
    } catch {
      window.clearTimeout(timer);
      if (isGet && attempt < 2) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        return run(attempt + 1);
      }
      throw new ApiError('Network unavailable. Check your internet connection.');
    }
    window.clearTimeout(timer);

    if (res.status === 401 && retry) {
      if (!refreshPromise) {
        refreshPromise = refreshSession().finally(() => {
          refreshPromise = null;
        });
      }
      const fresh = await refreshPromise;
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
        json?.error?.message || `Request failed (${res.status})`,
        res.status,
        json?.error?.code,
        json?.error?.details
      );
    }

    return json.data as T;
  };

  if (!isGet) return run(0);

  const p = run(0).finally(() => inflightGet.delete(path));
  inflightGet.set(path, p);
  return p;
}

export async function downloadCatalogPdf(): Promise<void> {
  const { accessToken } = getStoredTokens();
  const res = await fetch(`${API_BASE}/api/catalog/pdf`, {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
  });
  if (!res.ok) {
    throw new Error('Could not download catalog PDF');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'ANMOL-MOBILE-Wholesale-Catalog.pdf';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function shareOrDownloadOrderPdf(orderId: string, orderNumber: string): Promise<void> {
  const { accessToken } = getStoredTokens();
  const res = await fetch(`${API_BASE}/api/orders/${orderId}/pdf`, {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
  });
  if (!res.ok) {
    throw new Error('Could not generate ANMOL MOBILE Order History PDF');
  }
  const blob = await res.blob();
  const fileName = `ANMOL-MOBILE-Order-${orderNumber.replace(/[^a-zA-Z0-9_-]/g, '')}.pdf`;
  const nav = navigator as Navigator & {
    canShare?: (data: { files: File[] }) => boolean;
    share?: (data: { title?: string; text?: string; files?: File[] }) => Promise<void>;
  };

  if (typeof File !== 'undefined' && nav.share) {
    const file = new File([blob], fileName, { type: 'application/pdf' });
    if (!nav.canShare || nav.canShare({ files: [file] })) {
      try {
        await nav.share({
          title: `ANMOL MOBILE Order #${orderNumber}`,
          text: `ANMOL MOBILE Order History PDF (#${orderNumber}) for Admin WhatsApp (+91-8487864597)`,
          files: [file],
        });
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
