import { NextRequest, NextResponse } from 'next/server';

import { getApplicationsForUser } from '@/lib/server/camunda';
import { routeErrorResponse } from '@/lib/server/errors';
import { requireAuthenticatedUser } from '@/lib/server/session';

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuthenticatedUser(request);
    const applications = await getApplicationsForUser(user);
    return NextResponse.json(applications);
  } catch (error) {
    return routeErrorResponse(error, 'Failed to fetch applications');
  }
}
