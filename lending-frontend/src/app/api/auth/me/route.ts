import { NextRequest, NextResponse } from 'next/server';

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:2212';

export async function GET(request: NextRequest) {
  try {
    const response = await fetch(`${API_BASE}/api/auth/me`, {
      headers: {
        cookie: request.headers.get('cookie') || '',
      },
      cache: 'no-store',
    });

    if (!response.ok) {
      const result = await response.text();
      return new NextResponse(result, { status: response.status });
    }

    return NextResponse.json(await response.json(), { status: response.status });
  } catch (error) {
    console.error('Failed to fetch session:', error);
    return NextResponse.json({ error: 'Failed to fetch session' }, { status: 500 });
  }
}
