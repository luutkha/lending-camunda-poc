import 'server-only';

import { NextRequest } from 'next/server';

import type { SessionUser } from '@/lib/session-user';

import { RouteError } from './errors';

const BACKEND_API_BASE = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:2212';

async function parseResponseBody(response: Response): Promise<Record<string, unknown> | string | null> {
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      return await response.json() as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  try {
    return await response.text();
  } catch {
    return null;
  }
}

export async function getSessionUser(request: NextRequest): Promise<SessionUser | null> {
  const response = await fetch(`${BACKEND_API_BASE}/api/auth/me`, {
    headers: {
      cookie: request.headers.get('cookie') || '',
    },
    cache: 'no-store',
  });

  if (response.status === 401) {
    return null;
  }

  if (!response.ok) {
    const payload = await parseResponseBody(response);
    throw new RouteError(response.status, payload ?? { message: 'Failed to fetch session' });
  }

  return await response.json() as SessionUser;
}

export async function requireAuthenticatedUser(request: NextRequest): Promise<SessionUser> {
  const user = await getSessionUser(request);
  if (!user) {
    throw new RouteError(401, { message: 'Authentication required' });
  }
  return user;
}

export async function requireRole(
  request: NextRequest,
  role: SessionUser['role']
): Promise<SessionUser> {
  const user = await requireAuthenticatedUser(request);
  if (user.role !== role) {
    throw new RouteError(403, { message: 'You do not have access to this resource' });
  }
  return user;
}
