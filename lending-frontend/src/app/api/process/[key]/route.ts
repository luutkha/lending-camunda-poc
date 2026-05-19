import { NextRequest, NextResponse } from 'next/server';

import { getProcessInstanceForUser } from '@/lib/server/camunda';
import { routeErrorResponse } from '@/lib/server/errors';
import { requireAuthenticatedUser } from '@/lib/server/session';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ key: string }> }
) {
  try {
    const user = await requireAuthenticatedUser(request);
    const { key } = await params;
    const result = await getProcessInstanceForUser(key, user);
    return NextResponse.json(result);
  } catch (error) {
    return routeErrorResponse(error, 'Failed to fetch process');
  }
}
