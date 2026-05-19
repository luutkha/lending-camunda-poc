import { NextRequest, NextResponse } from 'next/server';

import { submitApplicationTaskForUser, validateApplicationTaskPayload } from '@/lib/server/camunda';
import { routeErrorResponse } from '@/lib/server/errors';
import { requireRole } from '@/lib/server/session';

export async function POST(request: NextRequest) {
  try {
    const user = await requireRole(request, 'USER');
    const body = await request.json();
    const taskId = typeof body?.taskId === 'string' ? body.taskId : '';
    const processInstanceKey = typeof body?.processInstanceKey === 'string' ? body.processInstanceKey : '';
    const variables =
      body?.variables && typeof body.variables === 'object' && !Array.isArray(body.variables)
        ? body.variables
        : null;

    if (!taskId || !processInstanceKey || !variables) {
      return NextResponse.json(
        { message: 'taskId, processInstanceKey, and variables are required' },
        { status: 400 }
      );
    }

    const validation = await validateApplicationTaskPayload(taskId, processInstanceKey, variables);

    if (!validation.data) {
      return NextResponse.json(
        {
          message: validation.errors[0]?.message || 'Invalid application payload',
          fieldErrors: validation.errors,
        },
        { status: 400 }
      );
    }

    const result = await submitApplicationTaskForUser(
      user,
      taskId,
      processInstanceKey,
      validation.data,
      request.headers.get('cookie') || ''
    );
    return NextResponse.json(result);
  } catch (error) {
    return routeErrorResponse(error, 'Failed to start process');
  }
}
