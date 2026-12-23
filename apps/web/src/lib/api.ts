import type { LoginResult, UserRole } from '@/lib/types';

// Thin API client for the SIEM dashboard. Stores the JWT in localStorage and
// replays it on every request; a 401 clears it and bounces to /login.
const BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
const TOKEN_KEY = 'siem_token';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

interface NestErrorPayload {
  message?: string | string[];
  error?: string;
}

async function parseErrorMessage(
  res: Response,
  fallback: string,
): Promise<string> {
  try {
    const body = (await res.json()) as NestErrorPayload;
    if (Array.isArray(body.message) && body.message.length > 0) {
      return body.message.join(', ');
    }
    if (typeof body.message === 'string' && body.message.trim().length > 0) {
      return body.message;
    }
    if (typeof body.error === 'string' && body.error.trim().length > 0) {
      return body.error;
    }
  } catch {
    // non-JSON response body
  }
  return fallback;
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getToken();
  const res = await fetch(`${BASE}/api/v1${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
  });

  if (res.status === 401 && typeof window !== 'undefined') {
    clearToken();
    if (window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
  }

  if (!res.ok) {
    const message = await parseErrorMessage(res, `API ${res.status}: ${path}`);
    throw new Error(message);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  mfaEnabled?: boolean;
}

// Exchange credentials for either a JWT session or an MFA challenge ticket.
export async function login(
  email: string,
  password: string,
): Promise<LoginResult> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 10_000);

  try {
    const res = await fetch(`${BASE}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const message = await parseErrorMessage(res, 'Invalid email or password');
      throw new Error(message);
    }
    const data = (await res.json()) as LoginResult;
    if (!data.mfaRequired && data.token) {
      setToken(data.token);
    }
    return data;
  } finally {
    window.clearTimeout(timeout);
  }
}

// Complete an MFA challenge login using a TOTP or backup code.
export async function verifyMfaLogin(
  mfaTicket: string,
  code: string,
): Promise<LoginResult> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 10_000);

  try {
    const res = await fetch(`${BASE}/api/v1/auth/mfa/verify-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mfaTicket, code }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const message = await parseErrorMessage(res, 'Invalid verification code');
      throw new Error(message);
    }
    const data = (await res.json()) as LoginResult;
    if (!data.token) {
      throw new Error('Authentication token missing from server response');
    }
    setToken(data.token);
    return data;
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function logout(): Promise<void> {
  const token = getToken();
  if (token && typeof window !== 'undefined') {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 2_000);
    try {
      await fetch(`${BASE}/api/v1/auth/logout`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        keepalive: true,
        signal: controller.signal,
      });
    } catch {
      // Best-effort revocation; always clear local state and redirect.
    } finally {
      window.clearTimeout(timeout);
    }
  }
  clearToken();
  if (typeof window !== 'undefined') {
    window.location.href = '/login';
  }
}
