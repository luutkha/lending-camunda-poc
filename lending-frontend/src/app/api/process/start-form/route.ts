import { NextRequest, NextResponse } from 'next/server';

import { getApplicationTaskFormForUser } from '@/lib/server/camunda';
import { routeErrorResponse } from '@/lib/server/errors';
import { requireRole } from '@/lib/server/session';

export async function GET(request: NextRequest) {
  try {
    const user = await requireRole(request, 'USER');
    const form = await getApplicationTaskFormForUser(user);
    return NextResponse.json(form);
  } catch (error) {
    return routeErrorResponse(error, 'Failed to fetch application form');
  }
}
