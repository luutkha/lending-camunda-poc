import { NextRequest, NextResponse } from 'next/server';

import { getApproverTasks } from '@/lib/server/camunda';
import { RouteError } from '@/lib/server/errors';
import { requireRole } from '@/lib/server/session';

export async function GET(request: NextRequest) {
  try {
    await requireRole(request, 'APPROVER');
    const tasks = await getApproverTasks();
    console.log(
      '[api/tasks] Returning tasks',
      tasks.map((task) => ({
        taskId: task.taskId,
        processInstanceKey: task.processInstanceKey,
        formKey: task.formKey,
        formExists: task.formExists,
      }))
    );
    return NextResponse.json({ success: true, tasks });
  } catch (error) {
    if (error instanceof RouteError) {
      return NextResponse.json(
        { success: false, error: error.message, tasks: [] },
        { status: error.status }
      );
    }

    console.error('Failed to fetch tasks:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch tasks', tasks: [] },
      { status: 500 }
    );
  }
}
