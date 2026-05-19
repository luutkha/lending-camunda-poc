'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { getUserTasks, isSupportedTaskFormKey } from '@/lib/zeebe';
import { ArrowLeft, Loader2, CheckCircle, ClipboardCheck, ExternalLink } from 'lucide-react';
import { getCurrentUser } from '@/lib/auth-client';

interface Task {
  taskId: string;
  taskType: string;
  processInstanceKey: string;
  elementId: string;
  variables: Record<string, unknown>;
  assignee?: string | null;
  candidateGroups?: string[];
  requiredRole?: string | null;
  formKey?: string | null;
  formExists?: boolean;
  formError?: string | null;
}

export default function TasksPage() {
  const router = useRouter();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [formWarning, setFormWarning] = useState('');

  const fetchTasks = async () => {
    try {
      const user = await getCurrentUser();
      console.debug('[TasksPage] Current user', user);
      if (!user) {
        router.replace('/login');
        return;
      }
      if (user.role !== 'APPROVER') {
        router.replace('/process');
        return;
      }

      const userTasks = await getUserTasks();
      const normalizedTasks = Array.isArray(userTasks) ? userTasks : [];
      console.debug('[TasksPage] Loaded tasks', normalizedTasks);
      setTasks(normalizedTasks);

      const invalidTasks = normalizedTasks.filter(
        (task) => !task.formExists || !isSupportedTaskFormKey(task.formKey)
      );
      setFormWarning(
        invalidTasks.length > 0
          ? `${invalidTasks.length} task(s) have an unknown form identifier and may redirect to the form-not-found page.`
          : ''
      );
    } catch (err) {
      console.error('[TasksPage] Failed to fetch tasks', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch tasks');
      setTasks([]);
      setFormWarning('');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTasks();
  }, [router]);

  const openTaskDetail = (task: Task) => {
    const href = `/tasks/${task.taskId}`;
    console.debug('[TasksPage] Navigate to task detail', {
      taskId: task.taskId,
      processInstanceKey: task.processInstanceKey,
      href,
    });
    router.push(href);
  };

  const openTaskFormError = (task: Task) => {
    const href = `/tasks/form-not-found?taskId=${encodeURIComponent(task.taskId)}&formKey=${encodeURIComponent(task.formKey || '')}`;
    console.debug('[TasksPage] Navigate to form-not-found', {
      taskId: task.taskId,
      formKey: task.formKey,
      href,
    });
    router.push(href);
  };

  useEffect(() => {
    if (!isLoading) {
      console.debug(
        '[TasksPage] Render state',
        tasks.map((task) => ({
          taskId: task.taskId,
          processInstanceKey: task.processInstanceKey,
          formKey: task.formKey,
          formExists: task.formExists,
          processHref: `/process/${task.processInstanceKey}`,
          reviewHref: `/tasks/${task.taskId}`,
        }))
      );
    }
  }, [isLoading, tasks]);

  return (
    <main className="max-w-4xl mx-auto px-4 py-8">
      <Link
        href="/"
        className="text-blue-600 hover:text-blue-800 flex items-center mb-6"
      >
        <ArrowLeft className="w-4 h-4 mr-1" /> Back to Home
      </Link>

      <h1 className="text-2xl font-bold mb-6">Pending Review Tasks</h1>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded text-red-700">
          {error}
        </div>
      )}

      {formWarning && (
        <div className="mb-4 p-4 bg-amber-50 border border-amber-200 rounded text-amber-800">
          {formWarning}
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        </div>
      ) : tasks.length === 0 ? (
        <div className="bg-white rounded-lg shadow p-8 text-center">
          <CheckCircle className="w-12 h-12 text-green-500 mx-auto mb-4" />
          <h2 className="text-lg font-semibold mb-2">No Pending Tasks</h2>
          <p className="text-gray-600">There are no loan review tasks waiting for you.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-white rounded-lg shadow overflow-x-auto">
            <table className="w-full min-w-[980px]">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-sm font-medium text-gray-500">
                    Task ID
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-gray-500">
                    Process Instance
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-gray-500">
                    Customer
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-gray-500">
                    Loan Amount
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-gray-500">
                    Role
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-gray-500">
                    Form
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-gray-500">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {tasks.map((task) => (
                  <tr key={task.taskId} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono text-sm">{task.taskId}</td>
                    <td className="px-4 py-3 font-mono text-sm">
                      {task.processInstanceKey}
                    </td>
                    <td className="px-4 py-3">
                      {(task.variables?.customerName as string) || 'N/A'}
                    </td>
                    <td className="px-4 py-3">
                      ${(task.variables?.loanAmount as number)?.toLocaleString() || 'N/A'}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700">
                        {task.requiredRole || 'APPROVER'}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-600">
                      {task.formKey || 'N/A'}
                    </td>
                    <td className="px-4 py-3">
                      {!task.formExists || !isSupportedTaskFormKey(task.formKey) ? (
                        <button
                          type="button"
                          onClick={() => openTaskFormError(task)}
                          className="inline-flex items-center gap-2 rounded border border-amber-300 px-3 py-2 text-sm font-medium text-amber-700 hover:bg-amber-50"
                        >
                          <ExternalLink className="h-4 w-4" />
                          Form Missing
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openTaskDetail(task)}
                          className="inline-flex items-center gap-2 rounded bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
                        >
                          <ClipboardCheck className="h-4 w-4" />
                          Open Approve Page
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </main>
  );
}
