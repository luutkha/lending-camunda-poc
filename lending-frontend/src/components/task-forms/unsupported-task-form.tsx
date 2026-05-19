'use client';

import { AlertTriangle } from 'lucide-react';

interface UnsupportedTaskFormProps {
  formKey?: string | null;
  taskType?: string | null;
}

export function UnsupportedTaskForm({ formKey, taskType }: UnsupportedTaskFormProps) {
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-amber-900">
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4" />
        <span className="font-medium">Unsupported task form</span>
      </div>
      <p className="mt-2 text-sm">
        No renderer is registered for this task yet.
      </p>
      <p className="mt-2 text-sm">
        formKey: <span className="font-mono">{formKey || 'N/A'}</span>
      </p>
      <p className="text-sm">
        taskType: <span className="font-mono">{taskType || 'N/A'}</span>
      </p>
    </div>
  );
}
