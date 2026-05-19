import { NextRequest, NextResponse } from 'next/server';

import { getApproverTask } from '@/lib/server/camunda';
import { routeErrorResponse } from '@/lib/server/errors';
import { requireRole } from '@/lib/server/session';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ taskId: string }> }
) {
  try {
    await requireRole(request, 'APPROVER');
    const { taskId } = await params;
    const result = await getApproverTask(taskId);
    return NextResponse.json(result);
  } catch (error) {
    return routeErrorResponse(error, 'Failed to fetch task');
  }
}
