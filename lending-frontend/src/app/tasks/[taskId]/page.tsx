'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { completeReviewTask, getTask, isSupportedTaskFormKey, TaskFormResolutionError } from '@/lib/zeebe';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { getCurrentUser } from '@/lib/auth-client';
import {
  createInitialStateFromCamundaForm,
  applyVariablesToCamundaForm,
  parseCamundaFormSchema,
  type CamundaFormSchema,
  type CamundaFormState,
  type CamundaFormValue,
} from '@/lib/camunda-form';
import { DynamicCamundaForm } from '@/components/forms/dynamic-camunda-form';
import { UnsupportedTaskForm } from '@/components/task-forms/unsupported-task-form';

export default function TaskDetailPage() {
  const params = useParams();
  const router = useRouter();
  const taskId = params.taskId as string;

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [processInstanceKey, setProcessInstanceKey] = useState('');
  const [formSchema, setFormSchema] = useState<CamundaFormSchema | null>(null);
  const [formData, setFormData] = useState<CamundaFormState>({});
  const [formKey, setFormKey] = useState<string | null>('loan-review-manual');
  const [taskType, setTaskType] = useState<string | null>(null);

  useEffect(() => {
    if (!taskId) return;

    const fetchTask = async () => {
      try {
        const user = await getCurrentUser();
        if (!user) {
          router.replace('/login');
          return;
        }
        if (user.role !== 'APPROVER') {
          router.replace('/process');
          return;
        }

        const task = await getTask(taskId);
        if (!task.formExists || !isSupportedTaskFormKey(task.formKey)) {
          router.replace(
            `/tasks/form-not-found?taskId=${encodeURIComponent(taskId)}&formKey=${encodeURIComponent(task.formKey || '')}`
          );
          return;
        }

        const schema = task.formSchema ? parseCamundaFormSchema(task.formSchema) : null;
        setFormSchema(schema);
        setFormData(
          schema
            ? applyVariablesToCamundaForm(createInitialStateFromCamundaForm(schema), schema, task.variables)
            : {}
        );
        setProcessInstanceKey(task.processInstanceKey);
        setFormKey(task.formKey || null);
        setTaskType(task.taskType || null);
      } catch (err) {
        if (err instanceof TaskFormResolutionError) {
          router.replace(
            `/tasks/form-not-found?taskId=${encodeURIComponent(err.taskId || taskId)}&formKey=${encodeURIComponent(err.formKey || '')}&message=${encodeURIComponent(err.message)}`
          );
          return;
        }

        setError(err instanceof Error ? err.message : 'Failed to load task');
      } finally {
        setIsLoading(false);
      }
    };

    fetchTask();
  }, [taskId]);

  const handleFieldChange = (key: string, value: CamundaFormValue) => {
    setFormData((current) => ({
      ...current,
      [key]: value,
    }));
  };

  const handleDecision = async (decision: 'APPROVED' | 'REJECT') => {
    setIsSubmitting(true);
    setError('');
    try {
      await completeReviewTask(taskId, decision, formData);
      router.push(processInstanceKey ? `/process/${processInstanceKey}` : '/tasks');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to complete task');
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderTaskForm = () => {
    if (!formSchema) {
      return <UnsupportedTaskForm formKey={formKey} taskType={taskType} />;
    }

    return (
      <>
        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
            {error}
          </div>
        )}

        <DynamicCamundaForm
          schema={formSchema}
          formData={formData}
          isSubmitting={isSubmitting}
          isDisabled={isLoading}
          showSubmitButton={false}
          onFieldChange={handleFieldChange}
          onSubmit={(event) => event.preventDefault()}
        />

        <div className="mt-6 flex gap-4">
          <button
            onClick={() => handleDecision('APPROVED')}
            disabled={isSubmitting}
            className="flex-1 py-3 px-6 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 disabled:opacity-50"
          >
            Approve
          </button>
          <button
            onClick={() => handleDecision('REJECT')}
            disabled={isSubmitting}
            className="flex-1 py-3 px-6 bg-red-600 text-white font-medium rounded-lg hover:bg-red-700 disabled:opacity-50"
          >
            Reject
          </button>
        </div>
      </>
    );
  };

  return (
    <main className="max-w-3xl mx-auto px-4 py-8">
      <Link
        href="/tasks"
        className="text-blue-600 hover:text-blue-800 flex items-center mb-6"
      >
        <ArrowLeft className="w-4 h-4 mr-1" /> Back to Tasks
      </Link>

      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b">
          <h1 className="text-2xl font-bold">Review Loan Application</h1>
          <p className="text-gray-500 text-sm mt-1">Task ID: {taskId}</p>
          <p className="text-gray-500 text-sm">Form Key: {formKey || 'N/A'}</p>
        </div>

        <div className="p-6">
          {isLoading && (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
            </div>
          )}

          {!isLoading && (
            renderTaskForm()
          )}
        </div>
      </div>
    </main>
  );
}
