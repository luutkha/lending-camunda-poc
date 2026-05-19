'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle, Clock, Loader2, XCircle, ClipboardCheck, ExternalLink } from 'lucide-react';
import { getCurrentUser, SessionUser } from '@/lib/auth-client';
import { ApplicationInfo, TaskInfo, getApplications, getUserTasks } from '@/lib/zeebe';

export default function ApplicationsPage() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [applications, setApplications] = useState<ApplicationInfo[]>([]);
  const [tasksByProcessInstance, setTasksByProcessInstance] = useState<Record<string, TaskInfo>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;

    const load = async () => {
      try {
        const sessionUser = await getCurrentUser();
        console.debug('[ApplicationsPage] Current user', sessionUser);
        if (!sessionUser) {
          router.replace('/login');
          return;
        }

        const [items, tasks] = await Promise.all([
          getApplications(),
          sessionUser.role === 'APPROVER' ? getUserTasks() : Promise.resolve([] as TaskInfo[]),
        ]);
        console.debug('[ApplicationsPage] Loaded applications', items);
        console.debug('[ApplicationsPage] Loaded approver tasks', tasks);

        const taskLookup = tasks.reduce<Record<string, TaskInfo>>((acc, task) => {
          if (task.processInstanceKey) {
            acc[task.processInstanceKey] = task;
          }
          return acc;
        }, {});

        if (mounted) {
          setUser(sessionUser);
          setApplications(items);
          setTasksByProcessInstance(taskLookup);
        }
      } catch (err) {
        console.error('[ApplicationsPage] Failed to load data', err);
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Failed to load applications');
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    load();

    return () => {
      mounted = false;
    };
  }, [router]);

  const openProcessDetail = (processInstanceKey: string) => {
    const href = `/process/${processInstanceKey}`;
    console.debug('[ApplicationsPage] Navigate to process detail', {
      processInstanceKey,
      href,
    });
    router.push(href);
  };

  const openTaskDetail = (taskId: string, processInstanceKey: string) => {
    const href = `/tasks/${taskId}`;
    console.debug('[ApplicationsPage] Navigate to task detail', {
      taskId,
      processInstanceKey,
      href,
    });
    router.push(href);
  };

  useEffect(() => {
    if (!loading) {
      console.debug('[ApplicationsPage] Render task lookup', tasksByProcessInstance);
    }
  }, [loading, tasksByProcessInstance]);

  const decisionBadge = (application: ApplicationInfo) => {
    const result = application.result || 'PENDING';
    if (result === 'APPROVED') {
      return <span className="px-2 py-1 rounded bg-green-100 text-green-700 text-xs font-medium">APPROVED</span>;
    }
    if (result === 'REJECTED') {
      return <span className="px-2 py-1 rounded bg-red-100 text-red-700 text-xs font-medium">REJECTED</span>;
    }
    return <span className="px-2 py-1 rounded bg-blue-100 text-blue-700 text-xs font-medium">PENDING</span>;
  };

  const statusIcon = (state: string) => {
    if (state === 'COMPLETED') return <CheckCircle className="w-4 h-4 text-green-500" />;
    if (state === 'ACTIVE') return <Clock className="w-4 h-4 text-blue-500" />;
    return <XCircle className="w-4 h-4 text-gray-500" />;
  };

  return (
    <main className="max-w-6xl mx-auto px-4 py-8">
      <Link href="/" className="text-blue-600 hover:text-blue-800 flex items-center mb-6">
        <ArrowLeft className="w-4 h-4 mr-1" /> Back to Home
      </Link>

      <h1 className="text-2xl font-bold mb-6">
        {user?.role === 'APPROVER' ? 'All Applications' : 'My Applications'}
      </h1>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        </div>
      ) : error ? (
        <div className="p-4 rounded border border-red-200 bg-red-50 text-red-700">{error}</div>
      ) : applications.length === 0 ? (
        <div className="bg-white rounded-lg shadow p-8 text-center text-gray-600">
          No applications found.
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-500">Application</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-500">Customer</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-500">Loan</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-500">Status</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-500">Decision</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-gray-500">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {applications.map((application) => (
                <tr key={application.key} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-sm">{application.key}</td>
                  <td className="px-4 py-3">
                    {(application.variables.customerName as string) || 'N/A'}
                  </td>
                  <td className="px-4 py-3">
                    ${((application.variables.loanAmount as number) || 0).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      {statusIcon(application.state)}
                      <span>{application.state}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">{decisionBadge(application)}</td>
                  <td className="px-4 py-3">
                    {user?.role === 'APPROVER' && tasksByProcessInstance[application.key] ? (
                      <button
                        type="button"
                        onClick={() =>
                          openTaskDetail(
                            tasksByProcessInstance[application.key].taskId,
                            application.key
                          )
                        }
                        className="inline-flex items-center gap-2 rounded bg-green-600 px-3 py-2 text-sm font-medium text-white hover:bg-green-700"
                      >
                        <ClipboardCheck className="h-4 w-4" />
                        Open Approve Page
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openProcessDetail(application.key)}
                        className="inline-flex items-center gap-2 rounded border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <ExternalLink className="h-4 w-4" />
                        Open Application
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
