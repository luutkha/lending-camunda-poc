'use client';

import type { SessionUser } from '@/lib/session-user';

export type { SessionUser } from '@/lib/session-user';

export async function login(username: string, password: string): Promise<SessionUser> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
    credentials: 'include',
  });

  if (!res.ok) {
    const error = await safeJson(res);
    throw new Error(error?.error || 'Failed to login');
  }

  return res.json();
}

export async function logout(): Promise<void> {
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const res = await fetch('/api/auth/me', { cache: 'no-store', credentials: 'include' });
  if (res.status === 401) {
    return null;
  }
  if (!res.ok) {
    throw new Error('Failed to fetch session');
  }
  return res.json();
}

async function safeJson(response: Response): Promise<{ error?: string } | null> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}
