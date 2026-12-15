import type { CommitteeRole } from '../types/database.ts';

export interface AuthUserProfile {
  sub: string;
  username: string;
  email: string;
  displayName: string;
  role: CommitteeRole;
  avatarUrl?: string | null;
  avatarFileId?: string | null;
}

// Held strictly in JS module memory (never localStorage or sessionStorage)
let memoryToken: string | null = null;
let memoryUser: AuthUserProfile | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const cb of listeners) cb();
}

export function subscribeAuthStore(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export function getAuthUser(): AuthUserProfile | null {
  return memoryUser;
}

export function setAuthSession(token: string, user: AuthUserProfile) {
  memoryToken = token;
  memoryUser = user;
  notify();
}

export function hydrateAuthUser(user: AuthUserProfile | null) {
  if (!user) return;
  memoryUser = user;
  notify();
}

export function clearAuthSession() {
  memoryToken = null;
  memoryUser = null;
  notify();
}

export async function logoutAuthSession(): Promise<void> {
  clearAuthSession();
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'X-Requested-With': 'EsportPeninjauanWeb',
      },
    });
  } catch {
    // Ignore network errors during logout
  }
}

async function requestJson<T>(
  url: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'EsportPeninjauanWeb');
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const res = await fetch(url, {
    ...init,
    credentials: 'include',
    headers,
  });
  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (!res.ok) {
    if (res.status === 401 && !url.startsWith('/api/auth/') && (memoryToken || memoryUser)) {
      clearAuthSession();
    }
    const errMsg =
      parsed &&
      typeof parsed === 'object' &&
      'error' in parsed &&
      typeof (parsed as { error?: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : res.status === 404 && url.startsWith('/api/')
          ? 'Layanan API (/api) tidak ditemukan (404). Pastikan fungsi serverless api/ dan vercel.json sudah ter-deploy di hosting Anda.'
          : `Permintaan gagal (${res.status}).`;
    throw new Error(errMsg);
  }

  return parsed as T;
}

export function apiGet<T>(url: string): Promise<T> {
  return requestJson<T>(url, { method: 'GET' });
}

export function apiPost<T>(url: string, body: unknown): Promise<T> {
  return requestJson<T>(url, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function apiPatch<T>(url: string, body: unknown): Promise<T> {
  return requestJson<T>(url, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function apiDelete<T>(url: string): Promise<T> {
  return requestJson<T>(url, { method: 'DELETE' });
}
