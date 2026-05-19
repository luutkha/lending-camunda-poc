import 'server-only';

import { parseCamundaFormSchema, validateCamundaFormPayload, type CamundaFormResponse } from '@/lib/camunda-form';
import type { ProcessInfo, ProcessStartFormDefinition, TaskInfo } from '@/lib/zeebe';
import type { SessionUser } from '@/lib/session-user';

import { RouteError } from './errors';
import { deletePendingProcess, getPendingProcess, setPendingProcess } from './pending-processes';

const CAMUNDA_AUTH_URL =
  process.env.CAMUNDA_AUTH_URL ||
  'http://localhost:18080/auth/realms/camunda-platform/protocol/openid-connect/token';
const CAMUNDA_CLIENT_ID = process.env.CAMUNDA_CLIENT_ID || 'zeebe';
const CAMUNDA_CLIENT_SECRET = process.env.CAMUNDA_CLIENT_SECRET || 'zecret';
const CAMUNDA_OPERATE_URL = process.env.CAMUNDA_OPERATE_URL || 'http://127.0.0.1:8081';
const CAMUNDA_TASKLIST_URL = process.env.CAMUNDA_TASKLIST_URL || 'http://127.0.0.1:8082';
const CAMUNDA_ZEEBE_URL = process.env.CAMUNDA_ZEEBE_URL || 'http://127.0.0.1:8088';
const BACKEND_API_BASE = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://127.0.0.1:2212';

const APPROVER_CANDIDATE_GROUP = 'approver';
const APPLICATION_USER_TASK_DEFINITION_ID = 'User_input_application_task';
const APPLICATION_FORM_ID = 'user_lending_application_form';
const APPROVER_REVIEW_TASK_DEFINITION_ID = 'Task_ManualReview';
const APPROVER_REVIEW_FORM_ID = 'approver_review_application_form';
const APPLICATION_USER_TASK_POLL_ATTEMPTS = 10;
const APPLICATION_USER_TASK_POLL_DELAY_MS = 500;
const PROCESS_INSTANCE_AVAILABILITY_WAIT_ATTEMPTS = 20;
const PROCESS_INSTANCE_AVAILABILITY_WAIT_DELAY_MS = 500;
const PROCESS_DB_FINDINGS_WAIT_ATTEMPTS = 20;
const PROCESS_DB_FINDINGS_WAIT_DELAY_MS = 500;
const SUPPORTED_FORM_KEYS = new Set(['loan-review-manual', 'approver_review_application_form']);
const PROCESS_DB_FINDINGS_REQUIRED_KEYS = [
  'customerFound',
  'customerStatus',
  'blacklistFlag',
  'existingLoanCount',
  'outstandingExposure',
  'dbRiskTier',
  'dbCheckMessage',
] as const;

let cachedToken: string | null = null;
let tokenExpiry = 0;

type JsonRecord = Record<string, unknown>;

interface ProcessStartResponse {
  processInstanceKey?: string | number;
}

function isRecord(value: unknown): value is JsonRecord {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function stringifyId(value: unknown): string | null {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return null;
}

async function parseResponse(response: Response): Promise<unknown> {
  const contentType = response.headers.get('content-type') || '';
  const text = await response.text();
  if (!text) {
    return null;
  }
  if (contentType.includes('application/json')) {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return text;
    }
  }
  return text;
}

async function getAuthToken(): Promise<string> {
  if (cachedToken && Date.now() < tokenExpiry - 60_000) {
    return cachedToken;
  }

  const response = await fetch(CAMUNDA_AUTH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: CAMUNDA_CLIENT_ID,
      client_secret: CAMUNDA_CLIENT_SECRET,
    }).toString(),
    cache: 'no-store',
  });

  const payload = await parseResponse(response);
  if (!response.ok || !isRecord(payload) || typeof payload.access_token !== 'string') {
    throw new RouteError(response.status || 500, payload, 'Failed to retrieve Camunda auth token');
  }

  cachedToken = payload.access_token;
  const expiresIn = typeof payload.expires_in === 'number' ? payload.expires_in : 300;
  tokenExpiry = Date.now() + (expiresIn * 1000);
  return cachedToken;
}

async function camundaRequest(
  url: string,
  options: {
    method?: string;
    body?: JsonRecord | string;
    contentType?: string;
  } = {}
): Promise<unknown> {
  const token = await getAuthToken();
  const headers = new Headers({
    Authorization: `Bearer ${token}`,
  });

  if (options.contentType) {
    headers.set('Content-Type', options.contentType);
  }

  const response = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body:
      typeof options.body === 'string'
        ? options.body
        : options.body
          ? JSON.stringify(options.body)
          : undefined,
    cache: 'no-store',
  });

  const payload = await parseResponse(response);
  if (!response.ok) {
    throw new RouteError(response.status, payload, 'Camunda request failed');
  }

  return payload;
}

async function backendRequest(
  path: string,
  sessionCookieHeader: string,
  body: JsonRecord
): Promise<unknown> {
  const headers = new Headers({
    'Content-Type': 'application/json',
  });

  if (sessionCookieHeader) {
    headers.set('Cookie', sessionCookieHeader);
  }

  const response = await fetch(`${BACKEND_API_BASE}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    cache: 'no-store',
  });

  const payload = await parseResponse(response);
  if (!response.ok) {
    throw new RouteError(response.status, payload, 'Backend ledger request failed');
  }

  return payload;
}

async function tasklistRequest(path: string): Promise<unknown> {
  const token = await getAuthToken();
  const response = await fetch(`${CAMUNDA_TASKLIST_URL}${path}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
    cache: 'no-store',
  });

  const payload = await parseResponse(response);
  if (!response.ok) {
    throw new RouteError(response.status, payload, 'Tasklist request failed');
  }

  return payload;
}

function normalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(normalizeValue);
  }

  if (isRecord(value)) {
    if ('value' in value && 'type' in value && Object.keys(value).length <= 2) {
      return normalizeValue(value.value);
    }

    return Object.fromEntries(
      Object.entries(value).map(([key, nestedValue]) => [key, normalizeValue(nestedValue)])
    );
  }

  return value;
}

function parseSerializedValue(rawValue: unknown): unknown {
  if (typeof rawValue !== 'string' || rawValue.trim() === '') {
    return rawValue;
  }

  try {
    return normalizeValue(JSON.parse(rawValue));
  } catch {
    return rawValue;
  }
}

function deriveResult(variables: JsonRecord): string {
  if (variables.finalDecision === 'APPROVED') {
    return 'APPROVED';
  }

  if (variables.reviewDecision === 'REJECT') {
    return 'REJECTED';
  }

  if (variables.decisionResult === 'REJECT') {
    return 'REJECTED';
  }

  if (variables.decisionResult === 'AUTO_APPROVE' || variables.decisionResult === 'APPROVED') {
    return 'APPROVED';
  }

  return 'PENDING';
}

function extractStringList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);
}

function deriveRequiredRole(task: JsonRecord): string | null {
  const candidateGroups = extractStringList(task.candidateGroups);
  return candidateGroups.some((group) => group.toLowerCase() === APPROVER_CANDIDATE_GROUP)
    ? 'APPROVER'
    : null;
}

function textOrNull(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function isSupportedFormIdentifier(value: string | null): boolean {
  return Boolean(value && SUPPORTED_FORM_KEYS.has(value));
}

function deriveFormKey(task: JsonRecord): string | null {
  const taskDefinitionId = textOrNull(task.taskDefinitionId);
  const explicitFormKey = textOrNull(task.formKey);
  if (isSupportedFormIdentifier(explicitFormKey)) {
    return explicitFormKey;
  }

  const explicitFormId = textOrNull(task.formId);
  if (isSupportedFormIdentifier(explicitFormId)) {
    return explicitFormId;
  }

  if (taskDefinitionId === APPROVER_REVIEW_TASK_DEFINITION_ID) {
    return APPROVER_REVIEW_FORM_ID;
  }

  if (explicitFormKey) {
    return explicitFormKey;
  }

  if (explicitFormId) {
    return explicitFormId;
  }

  return null;
}

function validateTaskFormKey(formKey: string | null): string | null {
  if (!formKey) {
    return 'Task form identifier is missing for this task';
  }

  if (!SUPPORTED_FORM_KEYS.has(formKey)) {
    return `Task form '${formKey}' is not supported by the backend`;
  }

  return null;
}

function instanceKeyOf(instance: JsonRecord): string | null {
  return (
    stringifyId(instance.key) ||
    stringifyId(instance.id) ||
    stringifyId(instance.processInstanceKey)
  );
}

function hasProcessDbFindings(variables: JsonRecord): boolean {
  return PROCESS_DB_FINDINGS_REQUIRED_KEYS.every((key) =>
    Object.prototype.hasOwnProperty.call(variables, key)
  );
}

function numberOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function enrichProcessInstance(instance: JsonRecord, variables: JsonRecord): ProcessInfo {
  return {
    ...(instance as unknown as ProcessInfo),
    key: instanceKeyOf(instance) || '',
    variables,
    result: deriveResult(variables),
  };
}

function canAccessProcess(user: SessionUser, instanceKey: string, variables: JsonRecord): boolean {
  if (user.role === 'APPROVER') {
    return true;
  }

  const applicantUserId = stringifyId(variables.applicantUserId);
  if (applicantUserId && applicantUserId === user.userId) {
    return true;
  }

  const applicantEmail = textOrNull(variables.applicantEmail);
  if (applicantEmail && applicantEmail.toLowerCase() === user.email.toLowerCase()) {
    return true;
  }

  const email = textOrNull(variables.email);
  if (email && email.toLowerCase() === user.email.toLowerCase()) {
    return true;
  }

  const customerId = textOrNull(variables.customerId);
  if (customerId && customerId.toLowerCase() === user.customerId.toLowerCase()) {
    return true;
  }

  const pending = getPendingProcess(instanceKey);
  return Boolean(pending && pending.userId === user.userId);
}

function buildPendingProcessResponse(instanceKey: string, user: SessionUser): ProcessInfo {
  const pending = getPendingProcess(instanceKey);
  if (!pending && user.role !== 'APPROVER') {
    throw new RouteError(404, { message: 'Application is still being indexed' });
  }

  if (pending && user.role !== 'APPROVER' && pending.userId !== user.userId) {
    throw new RouteError(403, { message: 'You do not have access to this application' });
  }

  const variables: JsonRecord = {};
  if (pending) {
    variables.customerId = pending.customerId;
    variables.customerName = pending.customerName;
    if (pending.email) {
      variables.email = pending.email;
    }
    if (pending.phone) {
      variables.phone = pending.phone;
    }
    if (typeof pending.annualIncome === 'number') {
      variables.annualIncome = pending.annualIncome;
    }
    if (typeof pending.creditScore === 'number') {
      variables.creditScore = pending.creditScore;
    }
    if (pending.employmentStatus) {
      variables.employmentStatus = pending.employmentStatus;
    }
    variables.loanAmount = pending.loanAmount;
  }

  return {
    key: instanceKey,
    bpmnProcessId: 'LendingProcess',
    state: 'ACTIVE',
    startDate: pending?.startDate || new Date().toISOString(),
    variables,
    result: 'PENDING',
    syncing: true,
  };
}

async function getProcessVariables(instanceKey: string): Promise<JsonRecord> {
  const payload = await camundaRequest(`${CAMUNDA_OPERATE_URL}/v1/variables/search`, {
    method: 'POST',
    body: {
      filter: {
        processInstanceKey: instanceKey,
      },
      size: 200,
    },
    contentType: 'application/json',
  });

  const root = isRecord(payload) ? payload : {};
  const items = Array.isArray(root.items) ? root.items : [];
  const variables: JsonRecord = {};

  for (const item of items) {
    if (!isRecord(item) || typeof item.name !== 'string') {
      continue;
    }
    variables[item.name] = parseSerializedValue(item.value);
  }

  return variables;
}

async function getProcessInstanceByKey(instanceKey: string): Promise<JsonRecord | null> {
  try {
    const payload = await camundaRequest(`${CAMUNDA_OPERATE_URL}/v1/process-instances/${instanceKey}`);
    return isRecord(payload) ? payload : null;
  } catch (error) {
    if (error instanceof RouteError && error.status === 404) {
      return null;
    }

    throw error;
  }
}

async function waitForProcessInstanceAvailability(instanceKey: string): Promise<JsonRecord | null> {
  for (let attempt = 0; attempt < PROCESS_INSTANCE_AVAILABILITY_WAIT_ATTEMPTS; attempt += 1) {
    const instance = await getProcessInstanceByKey(instanceKey);
    if (instance) {
      return instance;
    }

    await sleep(PROCESS_INSTANCE_AVAILABILITY_WAIT_DELAY_MS);
  }

  return null;
}

async function waitForProcessDbFindings(
  instance: JsonRecord,
  initialVariables: JsonRecord
): Promise<{ variables: JsonRecord; syncing: boolean }> {
  if (hasProcessDbFindings(initialVariables)) {
    return { variables: initialVariables, syncing: false };
  }

  if (textOrNull(instance.state) !== 'ACTIVE') {
    return { variables: initialVariables, syncing: false };
  }

  const instanceKey = instanceKeyOf(instance);
  if (!instanceKey) {
    return { variables: initialVariables, syncing: true };
  }

  let variables = initialVariables;
  for (let attempt = 0; attempt < PROCESS_DB_FINDINGS_WAIT_ATTEMPTS; attempt += 1) {
    await sleep(PROCESS_DB_FINDINGS_WAIT_DELAY_MS);
    variables = await getProcessVariables(instanceKey);

    if (hasProcessDbFindings(variables)) {
      return { variables, syncing: false };
    }
  }

  return { variables, syncing: true };
}

async function searchProcessInstances(payload: JsonRecord): Promise<JsonRecord[]> {
  const response = await camundaRequest(`${CAMUNDA_OPERATE_URL}/v1/process-instances/search`, {
    method: 'POST',
    body: payload,
    contentType: 'application/json',
  });

  if (Array.isArray(response)) {
    return response.filter(isRecord);
  }

  if (isRecord(response) && Array.isArray(response.items)) {
    return response.items.filter(isRecord);
  }

  return [];
}

async function searchTasks(payload: JsonRecord): Promise<JsonRecord[]> {
  const response = await camundaRequest(`${CAMUNDA_TASKLIST_URL}/v1/tasks/search`, {
    method: 'POST',
    body: payload,
    contentType: 'application/json',
  });

  return Array.isArray(response) ? response.filter(isRecord) : [];
}

function sleep(delayMs: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, delayMs);
  });
}

function extractTaskVariables(rawVariables: unknown): JsonRecord {
  if (!Array.isArray(rawVariables)) {
    return {};
  }

  const variables: JsonRecord = {};
  for (const variable of rawVariables) {
    if (!isRecord(variable) || typeof variable.name !== 'string') {
      continue;
    }
    variables[variable.name] = parseSerializedValue(variable.value);
  }

  return variables;
}

async function getTaskVariables(task: JsonRecord): Promise<JsonRecord> {
  const taskVariables = extractTaskVariables(task.variables);
  const processInstanceKey = stringifyId(task.processInstanceKey);
  if (!processInstanceKey) {
    return taskVariables;
  }

  const processVariables = await getProcessVariables(processInstanceKey);
  return {
    ...processVariables,
    ...taskVariables,
  };
}

function toTaskInfo(task: JsonRecord, allowInvalidForm: boolean): TaskInfo {
  const formKey = deriveFormKey(task);
  const formError = validateTaskFormKey(formKey);

  if (formError && !allowInvalidForm) {
    throw new RouteError(422, {
      message: formError,
      formKey,
    });
  }

  return {
    taskId: String(task.id ?? ''),
    taskType: String(task.taskDefinitionId ?? ''),
    processInstanceKey: String(task.processInstanceKey ?? ''),
    elementId: String(task.taskDefinitionId ?? ''),
    variables: {},
    assignee: textOrNull(task.assignee),
    candidateGroups: extractStringList(task.candidateGroups),
    requiredRole: deriveRequiredRole(task),
    formKey,
    formExists: formError == null,
    formError,
    formSchema: null,
    formVersion: null,
  };
}

export async function startProcessForUser(
  user: SessionUser
): Promise<{
  processInstanceKey: string;
  taskId: string;
  processDefinitionKey: string;
  formId: string;
  schema: string;
  version?: number | string | null;
}> {
  const payload = await camundaRequest(`${CAMUNDA_ZEEBE_URL}/v2/process-instances`, {
    method: 'POST',
    body: {
      processDefinitionId: 'LendingProcess',
      variables: {
        applicantUserId: user.userId,
        applicantUsername: user.username,
        applicantDisplayName: user.displayName,
        applicantEmail: user.email,
      },
    },
    contentType: 'application/json',
  });

  const processInstanceKey = stringifyId((payload as ProcessStartResponse)?.processInstanceKey);
  if (!processInstanceKey) {
    throw new RouteError(500, { message: 'Camunda did not return a processInstanceKey' });
  }

  setPendingProcess(processInstanceKey, {
    userId: user.userId,
    role: user.role,
    customerId: user.customerId,
    customerName: user.displayName,
    email: user.email,
    loanAmount: 0,
    startDate: new Date().toISOString(),
  });

  const applicationTask = await waitForApplicationInputTask(processInstanceKey);
  const form = await getUserTaskFormDefinition(applicationTask.taskId, applicationTask.processDefinitionKey);

  return {
    processInstanceKey,
    taskId: applicationTask.taskId,
    processDefinitionKey: applicationTask.processDefinitionKey,
    formId: form.formId,
    schema: form.schema,
    version: form.version,
  };
}

export async function getApplicationStartFormDefinition(): Promise<ProcessStartFormDefinition> {
  throw new RouteError(500, { message: 'Use getApplicationTaskFormForUser instead' });
}

export async function getApplicationTaskFormForUser(user: SessionUser): Promise<ProcessStartFormDefinition> {
  const result = await startProcessForUser(user);
  return {
    formId: result.formId,
    processDefinitionKey: result.processDefinitionKey,
    schema: result.schema,
    version: result.version,
    taskId: result.taskId,
    processInstanceKey: result.processInstanceKey,
  };
}

export async function validateApplicationTaskPayload(
  taskId: string,
  processInstanceKey: string,
  payload: unknown
): Promise<{ data?: Record<string, unknown>; errors: Array<{ field: string; message: string }> }> {
  const task = await getApplicationInputTask(taskId, processInstanceKey);
  const form = await getUserTaskFormDefinition(task.taskId, task.processDefinitionKey);
  const schema = parseCamundaFormSchema(form.schema);
  return validateCamundaFormPayload(schema, payload);
}

export async function submitApplicationTaskForUser(
  user: SessionUser,
  taskId: string,
  processInstanceKey: string,
  variables: Record<string, unknown>,
  sessionCookieHeader: string
): Promise<{ processInstanceKey: string }> {
  const task = await getApplicationInputTask(taskId, processInstanceKey);
  const variablesWithApplicant = {
    ...variables,
    applicantUserId: user.userId,
    applicantUsername: user.username,
    applicantDisplayName: user.displayName,
    applicantEmail: user.email,
  };

  await backendRequest('/api/ledger/submission', sessionCookieHeader, {
    processInstanceKey,
    customerId: textOrNull(variables.customerId) || user.customerId,
    customerName: textOrNull(variables.customerName) || user.displayName,
    requestedLoanAmount: numberOrNull(variables.loanAmount),
  });

  await completeApplicationInputTask(task.taskId, variablesWithApplicant);

  setPendingProcess(processInstanceKey, {
    userId: user.userId,
    role: user.role,
    customerId: textOrNull(variables.customerId) || user.customerId,
    customerName: textOrNull(variables.customerName) || user.displayName,
    email: textOrNull(variables.email) || user.email,
    phone: textOrNull(variables.phone) || undefined,
    annualIncome: numberOrNull(variables.annualIncome) || undefined,
    creditScore: numberOrNull(variables.creditScore) || undefined,
    employmentStatus: textOrNull(variables.employmentStatus) || undefined,
    loanAmount: numberOrNull(variables.loanAmount) || 0,
    startDate: new Date().toISOString(),
  });

  return { processInstanceKey };
}

export async function getApplicationsForUser(user: SessionUser): Promise<ProcessInfo[]> {
  const instances = await searchProcessInstances({
    size: 100,
    sort: [{ field: 'startDate', order: 'DESC' }],
  });

  const applications: ProcessInfo[] = [];
  for (const instance of instances) {
    const bpmnProcessId = textOrNull(instance.bpmnProcessId);
    if (bpmnProcessId && bpmnProcessId !== 'LendingProcess') {
      continue;
    }

    const instanceKey = instanceKeyOf(instance);
    if (!instanceKey) {
      continue;
    }

    const variables = await getProcessVariables(instanceKey);
    if (!canAccessProcess(user, instanceKey, variables)) {
      continue;
    }

    applications.push(enrichProcessInstance(instance, variables));
  }

  return applications;
}

export async function getProcessInstanceForUser(
  instanceKey: string,
  user: SessionUser
): Promise<ProcessInfo> {
  const payload = await getProcessInstanceByKey(instanceKey);
  const instance = payload || await waitForProcessInstanceAvailability(instanceKey);
  if (!instance) {
    return buildPendingProcessResponse(instanceKey, user);
  }

  const initialVariables = await getProcessVariables(instanceKey);
  if (!canAccessProcess(user, instanceKey, initialVariables)) {
    throw new RouteError(403, { message: 'You do not have access to this application' });
  }

  const { variables, syncing } = await waitForProcessDbFindings(instance, initialVariables);
  const result = enrichProcessInstance(instance, variables);

  if (!syncing) {
    deletePendingProcess(instanceKey);
  }

  return {
    ...result,
    syncing,
  };
}

export async function getApproverTasks(): Promise<TaskInfo[]> {
  const tasks = await searchTasks({
    state: 'CREATED',
    candidateGroup: APPROVER_CANDIDATE_GROUP,
    pageSize: 100,
  });

  const reviewTasks = tasks.filter((task) => task.taskDefinitionId === 'Task_ManualReview');
  return Promise.all(
    reviewTasks.map(async (task) => {
      const taskInfo = toTaskInfo(task, true);
      return {
        ...taskInfo,
        variables: await getTaskVariables(task),
      };
    })
  );
}

export async function getApproverTask(taskId: string): Promise<TaskInfo> {
  const tasks = await searchTasks({
    taskId,
  });

  const task = tasks[0];
  if (!task) {
    throw new RouteError(404, { message: `Task not found: ${taskId}` });
  }

  const taskInfo = toTaskInfo(task, false);
  const processDefinitionKey = stringifyId(task.processDefinitionKey);
  if (!processDefinitionKey) {
    throw new RouteError(500, { message: `Task '${taskId}' is missing processDefinitionKey` });
  }

  const form = await getUserTaskFormDefinition(taskId, processDefinitionKey);
  return {
    ...taskInfo,
    variables: await getTaskVariables(task),
    formSchema: form.schema,
    formVersion: form.version,
  };
}

function normalizeReviewDecision(decision: string | undefined): 'APPROVED' | 'REJECT' | null {
  const normalized = decision?.trim().toUpperCase();
  if (!normalized) {
    return null;
  }

  if (normalized === 'APPROVE' || normalized === 'APPROVED') {
    return 'APPROVED';
  }

  if (normalized === 'REJECT' || normalized === 'REJECTED') {
    return 'REJECT';
  }

  return null;
}

function toUserTaskAction(decision: 'APPROVED' | 'REJECT' | null): string {
  if (!decision) {
    return 'complete';
  }

  return decision === 'APPROVED' ? 'approve' : 'reject';
}

export async function completeApproverTask(
  taskId: string,
  decision: string | undefined,
  variables: Record<string, unknown> | undefined,
  sessionCookieHeader: string
): Promise<{ success: true; processInstanceKey: string }> {
  const normalizedDecision = normalizeReviewDecision(decision);
  if (!normalizedDecision) {
    throw new RouteError(400, { message: 'Decision must be APPROVED or REJECT' });
  }

  const tasks = await searchTasks({
    taskId,
    pageSize: 1,
  });

  const task = tasks[0];
  if (!task) {
    throw new RouteError(404, { message: `Task not found: ${taskId}` });
  }

  const processInstanceKey = stringifyId(task.processInstanceKey);
  if (!processInstanceKey) {
    throw new RouteError(500, { message: `Task '${taskId}' is missing processInstanceKey` });
  }

  const reviewerComment =
    typeof variables?.reviewerComment === 'string'
      ? variables.reviewerComment
      : '';

  await backendRequest('/api/ledger/review-decision', sessionCookieHeader, {
    processInstanceKey,
    decision: normalizedDecision,
    comment: reviewerComment,
  });

  await camundaRequest(`${CAMUNDA_ZEEBE_URL}/v2/user-tasks/${taskId}/completion`, {
    method: 'POST',
    body: {
      action: toUserTaskAction(normalizedDecision),
      variables: {
        ...(variables || {}),
        reviewDecision: normalizedDecision,
        reviewerComment,
      },
    },
    contentType: 'application/json',
  });

  return { success: true, processInstanceKey };
}

async function waitForApplicationInputTask(processInstanceKey: string): Promise<{
  taskId: string;
  processInstanceKey: string;
  processDefinitionKey: string;
}> {
  for (let attempt = 0; attempt < APPLICATION_USER_TASK_POLL_ATTEMPTS; attempt += 1) {
    const tasks = await searchTasks({
      state: 'CREATED',
      processInstanceKey,
      pageSize: 20,
    });

    const task = tasks.find(
      (candidate) => candidate.taskDefinitionId === APPLICATION_USER_TASK_DEFINITION_ID
    );

    if (task) {
      const processDefinitionKey = stringifyId(task.processDefinitionKey);
      if (!processDefinitionKey) {
        throw new RouteError(500, {
          message: `Task '${stringifyId(task.id) || APPLICATION_USER_TASK_DEFINITION_ID}' is missing processDefinitionKey`,
          processInstanceKey,
        });
      }

      return {
        taskId: String(task.id ?? ''),
        processInstanceKey,
        processDefinitionKey,
      };
    }

    await sleep(APPLICATION_USER_TASK_POLL_DELAY_MS);
  }

  throw new RouteError(504, {
    message: `Timed out waiting for Camunda task '${APPLICATION_USER_TASK_DEFINITION_ID}'`,
    formId: APPLICATION_FORM_ID,
    processInstanceKey,
  });
}

async function completeApplicationInputTask(
  taskId: string,
  input: Record<string, unknown>
): Promise<void> {
  await camundaRequest(`${CAMUNDA_ZEEBE_URL}/v2/user-tasks/${taskId}/completion`, {
    method: 'POST',
    body: {
      action: 'complete',
      variables: input,
    },
    contentType: 'application/json',
  });
}

async function getApplicationInputTask(taskId: string, processInstanceKey: string): Promise<{
  taskId: string;
  processInstanceKey: string;
  processDefinitionKey: string;
  formId: string;
}> {
  const tasks = await searchTasks({
    taskId,
    processInstanceKey,
    state: 'CREATED',
    pageSize: 10,
  });

  const task = tasks.find((candidate) =>
    candidate.taskDefinitionId === APPLICATION_USER_TASK_DEFINITION_ID &&
    stringifyId(candidate.id) === taskId &&
    stringifyId(candidate.processInstanceKey) === processInstanceKey
  );

  if (!task) {
    throw new RouteError(404, {
      message: `Application input task not found: ${taskId}`,
      taskId,
      processInstanceKey,
    });
  }

  const processDefinitionKey = stringifyId(task.processDefinitionKey);
  if (!processDefinitionKey) {
    throw new RouteError(500, {
      message: `Task '${taskId}' is missing processDefinitionKey`,
      taskId,
    });
  }

  return {
    taskId,
    processInstanceKey,
    processDefinitionKey,
    formId: textOrNull(task.formId) || APPLICATION_FORM_ID,
  };
}

async function getUserTaskFormDefinition(
  taskId: string,
  processDefinitionKey: string
): Promise<{
  formId: string;
  schema: string;
  version?: number | string | null;
}> {
  let task: JsonRecord | null = null;
  if (taskId) {
    const tasks = await searchTasks({
      taskId,
      pageSize: 1,
    });
    task = tasks[0] || null;
  }

  const formId = task ? textOrNull(task.formId) || APPLICATION_FORM_ID : APPLICATION_FORM_ID;

  const payload = await tasklistRequest(
    `/v1/forms/${encodeURIComponent(formId)}?processDefinitionKey=${encodeURIComponent(processDefinitionKey)}`
  ).catch((error) => {
    if (error instanceof RouteError && error.status === 404) {
      throw new RouteError(404, {
        message: `Camunda form '${formId}' is not available for processDefinitionKey ${processDefinitionKey}. Redeploy the BPMN together with the .form resource so Tasklist can resolve it.`,
        formId,
        processDefinitionKey,
        taskId,
      });
    }

    throw error;
  });

  if (!isRecord(payload) || typeof payload.schema !== 'string') {
    throw new RouteError(500, { message: 'Camunda returned an invalid user task form definition' });
  }

  return {
    formId: textOrNull(payload.formId) || formId,
    schema: payload.schema,
    version:
      typeof payload.version === 'number' || typeof payload.version === 'string'
        ? payload.version
        : null,
  };
}
