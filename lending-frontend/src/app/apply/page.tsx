'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';

import {
  applySessionDefaultsToCamundaForm,
  createInitialStateFromCamundaForm,
  parseCamundaFormSchema,
  validateCamundaFormPayload,
  type CamundaFormValue,
  type CamundaFormSchema,
  type CamundaFormState,
} from '@/lib/camunda-form';
import { getCurrentUser } from '@/lib/auth-client';
import { DynamicCamundaForm } from '@/components/forms/dynamic-camunda-form';
import { completeApplicationInputTask, getApplicationStartForm } from '@/lib/zeebe';

export default function LoanApplyPage() {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [formSchema, setFormSchema] = useState<CamundaFormSchema | null>(null);
  const [formData, setFormData] = useState<CamundaFormState>({});
  const [taskId, setTaskId] = useState('');
  const [processInstanceKey, setProcessInstanceKey] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const loadPage = async () => {
      try {
        const user = await getCurrentUser();
        if (!user) {
          router.replace('/login');
          return;
        }
        if (user.role !== 'USER') {
          router.replace('/process');
          return;
        }

        const formDefinition = await getApplicationStartForm();
        const schema = parseCamundaFormSchema(formDefinition.schema);
        const initialState = applySessionDefaultsToCamundaForm(
          createInitialStateFromCamundaForm(schema),
          schema,
          user
        );

        setFormSchema(schema);
        setFormData(initialState);
        setTaskId(formDefinition.taskId);
        setProcessInstanceKey(formDefinition.processInstanceKey);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load application form');
      } finally {
        setLoading(false);
      }
    };

    loadPage();
  }, [router]);

  const handleFieldChange = (key: string, value: CamundaFormValue) => {
    setFormData((current) => ({
      ...current,
      [key]: value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formSchema || !taskId || !processInstanceKey) {
      return;
    }

    setIsSubmitting(true);
    setError('');

    const validation = validateCamundaFormPayload(formSchema, formData);
    if (!validation.data) {
      setError(validation.errors[0]?.message || 'Please check the application form');
      setIsSubmitting(false);
      return;
    }

    try {
      await completeApplicationInputTask(taskId, processInstanceKey, validation.data);
      router.push('/apply/submitted');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start process');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="max-w-2xl mx-auto px-4 py-8">
      <Link
        href="/"
        className="text-blue-600 hover:text-blue-800 flex items-center mb-6"
      >
        <ArrowLeft className="w-4 h-4 mr-1" /> Back to Home
      </Link>

      <div className="bg-white rounded-lg shadow p-6">
        <h1 className="text-2xl font-bold mb-6">Loan Application</h1>

        <div className="mb-6 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
          <p className="font-semibold text-slate-900">Demo customer IDs</p>
          <p className="mt-2"><code>CUST-ALICE</code> passes the PostgreSQL customer check.</p>
          <p><code>CUST-BOB</code> routes to manual review because exposure is high.</p>
          <p><code>CUST-BLOCKED</code> is rejected from the DB blacklist.</p>
          <p><code>CUST-REVIEW</code> also routes to manual review from exposure data.</p>
        </div>

        {loading && (
          <div className="flex justify-center py-6">
            <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
          </div>
        )}

        {error && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded text-red-700">
            {error}
          </div>
        )}

        {!loading && formSchema && (
          <DynamicCamundaForm
            schema={formSchema}
            formData={formData}
            isSubmitting={isSubmitting}
            isDisabled={loading}
            submitLabel="Submit Application"
            submittingLabel="Submitting..."
            onFieldChange={handleFieldChange}
            onSubmit={handleSubmit}
          />
        )}
      </div>
    </main>
  );
}
