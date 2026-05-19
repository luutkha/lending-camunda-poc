import { NextRequest, NextResponse } from 'next/server';

import { completeApproverTask } from '@/lib/server/camunda';
import { routeErrorResponse } from '@/lib/server/errors';
import { requireRole } from '@/lib/server/session';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ taskId: string }> }
) {
  try {
    await requireRole(request, 'APPROVER');
    const { taskId } = await params;
    const body = await request.json() as { decision?: string; variables?: Record<string, unknown> };
    const result = await completeApproverTask(
      taskId,
      body.decision,
      body.variables,
      request.headers.get('cookie') || ''
    );
    return NextResponse.json(result);
  } catch (error) {
    return routeErrorResponse(error, 'Failed to complete task');
  }
}
