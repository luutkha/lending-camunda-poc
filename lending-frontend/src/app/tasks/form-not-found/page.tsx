import Link from 'next/link';
import { AlertTriangle, ArrowLeft } from 'lucide-react';

interface TaskFormNotFoundPageProps {
  searchParams?: Promise<{
    taskId?: string;
    formKey?: string;
    message?: string;
  }>;
}

export default async function TaskFormNotFoundPage({ searchParams }: TaskFormNotFoundPageProps) {
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const taskId = resolvedSearchParams?.taskId || 'N/A';
  const formKey = resolvedSearchParams?.formKey || 'N/A';
  const message =
    resolvedSearchParams?.message || 'The requested task form does not exist or is not supported.';

  return (
    <main className="max-w-2xl mx-auto px-4 py-8">
      <Link
        href="/tasks"
        className="text-blue-600 hover:text-blue-800 flex items-center mb-6"
      >
        <ArrowLeft className="w-4 h-4 mr-1" /> Back to Tasks
      </Link>

      <div className="bg-white rounded-lg shadow border border-amber-200">
        <div className="p-6 border-b">
          <h1 className="text-2xl font-bold">Task Form Not Found</h1>
          <p className="text-gray-500 text-sm mt-1">Task ID: {taskId}</p>
        </div>

        <div className="p-6">
          <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-amber-900">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              <span className="font-medium">{message}</span>
            </div>
          </div>

          <div className="space-y-3 text-sm text-gray-700">
            <p>
              <span className="font-medium">Form Key:</span> <span className="font-mono">{formKey}</span>
            </p>
            <p>
              This usually means the BPMN task points to a form identifier that the backend or frontend does not recognize yet.
            </p>
          </div>

          <div className="mt-6">
            <Link
              href="/tasks"
              className="inline-flex items-center rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
            >
              Return to Tasks
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
