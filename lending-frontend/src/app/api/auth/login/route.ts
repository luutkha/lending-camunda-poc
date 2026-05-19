import { NextRequest, NextResponse } from 'next/server';

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:2212';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const response = await fetch(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    });

    const result = await response.json();
    const nextResponse = NextResponse.json(
      response.ok ? result : { error: result?.message || 'Failed to login' },
      { status: response.status }
    );

    const sessionCookie = parseSessionCookie(response.headers.get('set-cookie'));
    if (sessionCookie) {
      nextResponse.cookies.set({
        name: sessionCookie.name,
        value: sessionCookie.value,
        httpOnly: true,
        sameSite: 'lax',
        path: sessionCookie.path || '/',
        maxAge: sessionCookie.maxAge,
      });
    }

    return nextResponse;
  } catch (error) {
    console.error('Failed to login:', error);
    return NextResponse.json({ error: 'Failed to login' }, { status: 500 });
  }
}

function parseSessionCookie(rawHeader: string | null): {
  name: string;
  value: string;
  path?: string;
  maxAge?: number;
} | null {
  if (!rawHeader) {
    return null;
  }

  const parts = rawHeader.split(';').map((part) => part.trim());
  const [nameValue, ...attributes] = parts;
  const separatorIndex = nameValue.indexOf('=');
  if (separatorIndex < 0) {
    return null;
  }

  const name = nameValue.slice(0, separatorIndex);
  const value = nameValue.slice(separatorIndex + 1);
  const path = attributes.find((attribute) => attribute.startsWith('Path='))?.slice(5);
  const maxAgeRaw = attributes.find((attribute) => attribute.startsWith('Max-Age='))?.slice(8);

  return {
    name,
    value,
    path,
    maxAge: maxAgeRaw ? Number(maxAgeRaw) : undefined,
  };
}
