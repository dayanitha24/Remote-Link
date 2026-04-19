/**
 * api/client.ts
 * Central API layer — all HTTP calls go through here.
 * Base URL points to the Express backend via Vite proxy in dev,
 * or VITE_API_URL env var in production.
 */

import type { AuthResponse, LoginPayload, ConnectPayload, ConnectResponse, Session } from '../types';

const BASE_URL = import.meta.env.VITE_API_URL || '/api';

// ─── Helpers ──────────────────────────────────────────────

// ─── Proactive token refresh ──────────────────────────────
// Refresh the token if it's older than 20 minutes to prevent mid-session expiry.
let lastRefresh = Date.now();
async function maybeRefreshToken(): Promise<void> {
  const token = localStorage.getItem('ras_token');
  if (!token) return;
  if (Date.now() - lastRefresh < 20 * 60 * 1000) return; // <20 min ago, skip
  try {
    const res = await fetch(`${BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      localStorage.setItem('ras_token', data.token);
      lastRefresh = Date.now();
    }
  } catch {
    // Non-critical — ignore silently
  }
}

function getAuthHeaders(): HeadersInit {
  const token = localStorage.getItem('ras_token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

// Global 401 handler — fires a custom event that App.tsx listens to for auto-logout
function handle401() {
  localStorage.removeItem('ras_token');
  localStorage.removeItem('ras_user');
  window.dispatchEvent(new CustomEvent('auth:expired'));
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    handle401();
    throw new Error('Session expired — please log in again');
  }
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || `HTTP ${res.status}`);
  }
  return data as T;
}

// ─── Auth API ─────────────────────────────────────────────

/** POST /api/auth/login → returns JWT token + user */
export async function apiLogin(payload: LoginPayload): Promise<AuthResponse> {
  const res = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleResponse<AuthResponse>(res);
}

/** POST /api/auth/logout — invalidates server-side session */
export async function apiLogout(): Promise<void> {
  await fetch(`${BASE_URL}/auth/logout`, {
    method: 'POST',
    headers: getAuthHeaders(),
  });
}

// ─── Connect API ──────────────────────────────────────────

/** POST /api/connect → initiates a remote session, returns sessionId + signalKey */
export async function apiConnect(payload: ConnectPayload): Promise<ConnectResponse> {
  await maybeRefreshToken();
  const res = await fetch(`${BASE_URL}/connect`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });
  return handleResponse<ConnectResponse>(res);
}

/** DELETE /api/connect/:sessionId → ends a session */
export async function apiDisconnect(sessionId: string): Promise<void> {
  await fetch(`${BASE_URL}/connect/${sessionId}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });
}

// ─── Session API ──────────────────────────────────────────

/** GET /api/session → list all sessions for current user */
export async function apiGetSessions(): Promise<Session[]> {
  const res = await fetch(`${BASE_URL}/session`, {
    headers: getAuthHeaders(),
  });
  return handleResponse<Session[]>(res);
}

/** GET /api/session/:id → get a specific session */
export async function apiGetSession(id: string): Promise<Session> {
  const res = await fetch(`${BASE_URL}/session/${id}`, {
    headers: getAuthHeaders(),
  });
  return handleResponse<Session>(res);
}
