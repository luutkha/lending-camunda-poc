export interface LoanApplicationInput {
  customerId: string;
  customerName: string;
  email: string;
  phone: string;
  annualIncome: number;
  creditScore: number;
  employmentStatus: 'EMPLOYED' | 'SELF_EMPLOYED' | 'UNEMPLOYED';
  loanAmount: number;
}

export interface TaskInfo {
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
  formSchema?: string | null;
  formVersion?: number | string | null;
}

export interface ProcessInfo {
  key: string;
  bpmnProcessId: string;
  state: string;
  startDate: string;
  result?: string;
  syncing?: boolean;
  variables: Record<string, unknown>;
}

export interface ApplicationInfo extends ProcessInfo {
  variables: Record<string, unknown>;
}

export interface ProcessStartFormDefinition {
  formId: string;
  processDefinitionKey: string;
  schema: string;
  version?: number | string | null;
  taskId: string;
  processInstanceKey: string;
}

const API_BASE = '/api';
export const SUPPORTED_TASK_FORM_KEYS = new Set(['loan-review-manual', 'approver_review_application_form']);

export class TaskFormResolutionError extends Error {
  status?: number;
  formKey?: string | null;
  taskId?: string | null;

  constructor(message: string, options?: { status?: number; formKey?: string | null; taskId?: string | null }) {
    super(message);
    this.name = 'TaskFormResolutionError';
    this.status = options?.status;
    this.formKey = options?.formKey ?? null;
    this.taskId = options?.taskId ?? null;
  }
}

function normalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(normalizeValue);
  }

  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;

    if ('value' in record && 'type' in record && Object.keys(record).length <= 2) {
      return normalizeValue(record.value);
    }

    return Object.fromEntries(
      Object.entries(record).map(([key, nestedValue]) => [key, normalizeValue(nestedValue)])
    );
  }

  return value;
}

function normalizeTask(task: TaskInfo): TaskInfo {
  return {
    ...task,
    variables: normalizeValue(task.variables) as Record<string, unknown>,
  };
}

export function isSupportedTaskFormKey(formKey?: string | null): boolean {
  return Boolean(formKey && SUPPORTED_TASK_FORM_KEYS.has(formKey));
}

async function parseErrorMessage(res: Response, fallbackMessage: string): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return { message: fallbackMessage };
  }
}

function normalizeProcess(process: ProcessInfo): ProcessInfo {
  return {
    ...process,
    variables: normalizeValue(process.variables) as Record<string, unknown>,
  };
}

export async function startLoanProcess(input: Record<string, unknown>): Promise<string> {
  const res = await fetch(`${API_BASE}/process/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const error = await parseErrorMessage(res, 'Failed to start process');
    throw new Error(String(error.message || error.error || 'Failed to start process'));
  }
  const data = await res.json();
  return data.processInstanceKey;
}

export async function getApplicationStartForm(): Promise<ProcessStartFormDefinition> {
  const res = await fetch(`${API_BASE}/process/start-form`, { cache: 'no-store' });
  if (!res.ok) {
    const error = await parseErrorMessage(res, 'Failed to fetch application form');
    throw new Error(String(error.message || error.error || 'Failed to fetch application form'));
  }

  return res.json();
}

export async function completeApplicationInputTask(
  taskId: string,
  processInstanceKey: string,
  variables: Record<string, unknown>
): Promise<string> {
  const res = await fetch(`${API_BASE}/process/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      taskId,
      processInstanceKey,
      variables,
    }),
  });
  if (!res.ok) {
    const error = await parseErrorMessage(res, 'Failed to submit application');
    throw new Error(String(error.message || error.error || 'Failed to submit application'));
  }

  const data = await res.json();
  return data.processInstanceKey;
}

export async function getUserTasks(): Promise<TaskInfo[]> {
  const res = await fetch(`${API_BASE}/tasks`);
  if (!res.ok) throw new Error('Failed to fetch tasks');
  const data = await res.json();
  const tasks = Array.isArray(data) ? data : (data.tasks ?? []);
  return tasks.map(normalizeTask);
}

export async function getTask(taskId: string): Promise<TaskInfo> {
  const res = await fetch(`${API_BASE}/tasks/${taskId}`);
  if (!res.ok) {
    const error = await parseErrorMessage(res, 'Failed to fetch task');
    throw new TaskFormResolutionError(
      String(error.message || error.error || 'Failed to fetch task'),
      {
        status: res.status,
        formKey: typeof error.formKey === 'string' ? error.formKey : null,
        taskId,
      }
    );
  }

  const task = normalizeTask(await res.json());
  if (!task.formExists || !isSupportedTaskFormKey(task.formKey)) {
    throw new TaskFormResolutionError(
      task.formError || `Task form '${task.formKey || 'unknown'}' is not supported by the frontend`,
      {
        status: 422,
        formKey: task.formKey,
        taskId,
      }
    );
  }

  return task;
}

export async function completeReviewTask(
  taskId: string,
  decision: 'APPROVED' | 'REJECT',
  variables?: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const res = await fetch(`${API_BASE}/tasks/${taskId}/complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ decision, variables }),
  });
  if (!res.ok) throw new Error('Failed to complete task');
  return res.json();
}

export async function getProcess(processInstanceKey: string): Promise<ProcessInfo> {
  const res = await fetch(`${API_BASE}/process/${processInstanceKey}`);
  if (!res.ok) throw new Error('Failed to fetch process');
  return normalizeProcess(await res.json());
}

export async function getApplications(): Promise<ApplicationInfo[]> {
  const res = await fetch(`${API_BASE}/applications`);
  if (!res.ok) throw new Error('Failed to fetch applications');
  const data = await res.json();
  return (Array.isArray(data) ? data : []).map((item) => normalizeProcess(item as ProcessInfo)) as ApplicationInfo[];
}
