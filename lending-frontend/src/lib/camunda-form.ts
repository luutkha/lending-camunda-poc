import type { SessionUser } from '@/lib/session-user';

export interface CamundaFormResponse {
  id: string;
  processDefinitionKey: string;
  schema: string;
  version?: number | string | null;
  tenantId?: string | null;
  isDeleted?: boolean;
}

interface CamundaValidate {
  required?: boolean;
  validationType?: 'email' | 'phone' | 'custom' | '' | null;
  pattern?: string;
  minLength?: number | string;
  maxLength?: number | string;
  min?: number | string;
  max?: number | string;
}

interface CamundaLayout {
  row?: string;
  columns?: number | null;
}

interface CamundaConditional {
  hide?: string;
}

interface CamundaValueOption {
  label?: string;
  value?: string;
}

interface CamundaBaseComponent {
  id?: string;
  key?: string;
  label?: string;
  type: string;
  defaultValue?: unknown;
  validate?: CamundaValidate;
  readonly?: boolean;
  hideIf?: string;
  text?: string;
  values?: CamundaValueOption[];
  layout?: CamundaLayout;
  conditional?: CamundaConditional;
}

export interface CamundaTextfieldComponent extends CamundaBaseComponent {
  type: 'textfield';
}

export interface CamundaNumberComponent extends CamundaBaseComponent {
  type: 'number';
}

export interface CamundaSelectComponent extends CamundaBaseComponent {
  type: 'select';
  values?: Array<{
    label?: string;
    value?: string;
  }>;
}

export interface CamundaTextareaComponent extends CamundaBaseComponent {
  type: 'textarea';
}

export interface CamundaCheckboxComponent extends CamundaBaseComponent {
  type: 'checkbox';
}

export interface CamundaRadioComponent extends CamundaBaseComponent {
  type: 'radio';
}

export interface CamundaChecklistComponent extends CamundaBaseComponent {
  type: 'checklist';
}

export interface CamundaDatetimeComponent extends CamundaBaseComponent {
  type: 'datetime';
}

export interface CamundaSeparatorComponent extends CamundaBaseComponent {
  type: 'separator';
}

export interface CamundaTextComponent extends CamundaBaseComponent {
  type: 'text';
}

export type CamundaFormComponent =
  | CamundaTextfieldComponent
  | CamundaNumberComponent
  | CamundaSelectComponent
  | CamundaTextareaComponent
  | CamundaCheckboxComponent
  | CamundaRadioComponent
  | CamundaChecklistComponent
  | CamundaDatetimeComponent
  | CamundaSeparatorComponent
  | CamundaTextComponent;

export interface CamundaFormSchema {
  id?: string;
  type?: string;
  components: CamundaFormComponent[];
}

export type CamundaFormValue = string | boolean | string[];
export type CamundaFormState = Record<string, CamundaFormValue>;

export interface CamundaFormValidationIssue {
  field: string;
  message: string;
}

export interface CamundaFormValidationResult {
  data?: Record<string, unknown>;
  errors: CamundaFormValidationIssue[];
}

const AUTO_FILL_FIELD_MAP: Record<string, keyof SessionUser> = {
  customerId: 'customerId',
  customerName: 'displayName',
  email: 'email',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function normalizeString(value: unknown): string {
  if (typeof value === 'string') {
    return value.trim();
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }

  return '';
}

function normalizeBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized === 'true' || normalized === 'on' || normalized === 'yes';
  }

  if (typeof value === 'number') {
    return value !== 0;
  }

  return false;
}

function normalizeChecklist(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => normalizeString(item))
      .filter(Boolean);
  }

  const normalized = normalizeString(value);
  return normalized ? [normalized] : [];
}

function normalizeFormValue(component: CamundaFormComponent, value: unknown): CamundaFormValue {
  if (component.type === 'checkbox') {
    return normalizeBoolean(value);
  }

  if (component.type === 'checklist') {
    return normalizeChecklist(value);
  }

  return normalizeString(value);
}

function normalizeNumberRule(value: number | string | undefined): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function normalizeLengthRule(value: number | string | undefined): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function isRenderableComponent(component: unknown): component is CamundaFormComponent {
  return (
    isRecord(component) &&
    typeof component.type === 'string' &&
    ['textfield', 'number', 'select', 'textarea', 'checkbox', 'radio', 'checklist', 'datetime', 'separator', 'text'].includes(component.type) &&
    (component.key === undefined || typeof component.key === 'string')
  );
}

function componentLabel(component: CamundaFormComponent): string {
  return component.label?.trim() || component.key || 'Field';
}

function textInputType(component: CamundaTextfieldComponent): 'text' | 'email' | 'tel' {
  if (component.validate?.validationType === 'email') {
    return 'email';
  }

  if (component.validate?.validationType === 'phone') {
    return 'tel';
  }

  return 'text';
}

function hasComponentKey(component: CamundaFormComponent): component is CamundaFormComponent & { key: string } {
  return typeof component.key === 'string' && component.key.trim() !== '';
}

function normalizeConditionLiteral(rawValue: string): string | boolean {
  const trimmed = rawValue.trim();
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith('\'') && trimmed.endsWith('\''))) {
    return trimmed.slice(1, -1);
  }

  const normalized = trimmed.toLowerCase();
  if (normalized === 'true') {
    return true;
  }

  if (normalized === 'false') {
    return false;
  }

  return trimmed;
}

function compareConditionValue(actualValue: unknown, expectedValue: string | boolean): boolean {
  if (Array.isArray(actualValue)) {
    return actualValue.some((item) => compareConditionValue(item, expectedValue));
  }

  if (typeof expectedValue === 'boolean') {
    return normalizeBoolean(actualValue) === expectedValue;
  }

  return normalizeString(actualValue) === expectedValue;
}

function conditionExpressionOf(component: CamundaFormComponent): string {
  return component.hideIf?.trim() || component.conditional?.hide?.trim() || '';
}

export function isComponentHidden(
  component: CamundaFormComponent,
  values: Record<string, unknown> = {}
): boolean {
  const expression = conditionExpressionOf(component);
  if (!expression) {
    return false;
  }

  if (expression === '= true') {
    return true;
  }

  if (expression === '= false') {
    return false;
  }

  const normalizedExpression = expression.startsWith('=') ? expression.slice(1).trim() : expression;
  const match = normalizedExpression.match(/^([A-Za-z0-9_.-]+)\s*(=|!=|==)\s*(.+)$/);
  if (!match) {
    return false;
  }

  const [, fieldName, operator, expectedRawValue] = match;
  const actualValue = values[fieldName];
  const expectedValue = normalizeConditionLiteral(expectedRawValue);
  const isEqual = compareConditionValue(actualValue, expectedValue);
  if (operator === '!=') {
    return !isEqual;
  }

  return isEqual;
}

function hasMeaningfulValue(value: CamundaFormValue | undefined): boolean {
  if (value === undefined) {
    return false;
  }

  if (typeof value === 'boolean') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.length > 0;
  }

  return value.trim() !== '';
}

function validateTextComponent(
  component: CamundaTextfieldComponent,
  rawValue: unknown
): { value?: string; error?: string } {
  return validateTextLikeComponent(component, rawValue);
}

function validateTextLikeComponent(
  component: CamundaTextfieldComponent | CamundaTextareaComponent | CamundaDatetimeComponent,
  rawValue: unknown
): { value?: string; error?: string } {
  const value = normalizeString(rawValue);
  const label = componentLabel(component);

  if (component.validate?.required && !value) {
    return { error: `${label} is required` };
  }

  if (!value) {
    return { value };
  }

  const validationType = component.validate?.validationType;
  if (validationType === 'email') {
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(value)) {
      return { error: `${label} must be a valid email address` };
    }
  }

  if (validationType === 'phone') {
    const phonePattern = /^\+?[0-9()\-\s]{6,}$/;
    if (!phonePattern.test(value)) {
      return { error: `${label} must be a valid phone number` };
    }
  }

  const minLength = normalizeLengthRule(component.validate?.minLength);
  if (minLength !== null && value.length < minLength) {
    return { error: `${label} must be at least ${minLength} characters` };
  }

  const maxLength = normalizeLengthRule(component.validate?.maxLength);
  if (maxLength !== null && value.length > maxLength) {
    return { error: `${label} must be at most ${maxLength} characters` };
  }

  if (component.validate?.pattern) {
    const regex = new RegExp(component.validate.pattern);
    if (!regex.test(value)) {
      return { error: `${label} is invalid` };
    }
  }

  return { value };
}

function validateTextareaComponent(
  component: CamundaTextareaComponent,
  rawValue: unknown
): { value?: string; error?: string } {
  return validateTextLikeComponent(component, rawValue);
}

function validateNumberComponent(
  component: CamundaNumberComponent,
  rawValue: unknown
): { value?: number; error?: string } {
  const normalized = normalizeString(rawValue);
  const label = componentLabel(component);

  if (component.validate?.required && !normalized) {
    return { error: `${label} is required` };
  }

  if (!normalized) {
    return {};
  }

  const value = Number(normalized);
  if (!Number.isFinite(value)) {
    return { error: `${label} must be a valid number` };
  }

  const min = normalizeNumberRule(component.validate?.min);
  if (min !== null && value < min) {
    return { error: `${label} must be at least ${min}` };
  }

  const max = normalizeNumberRule(component.validate?.max);
  if (max !== null && value > max) {
    return { error: `${label} must be at most ${max}` };
  }

  return { value };
}

function validateSelectComponent(
  component: CamundaSelectComponent,
  rawValue: unknown
): { value?: string; error?: string } {
  return validateChoiceComponent(component, rawValue);
}

function validateChoiceComponent(
  component: CamundaSelectComponent | CamundaRadioComponent,
  rawValue: unknown
): { value?: string; error?: string } {
  const value = normalizeString(rawValue);
  const label = componentLabel(component);

  if (component.validate?.required && !value) {
    return { error: `${label} is required` };
  }

  if (!value) {
    return { value };
  }

  const allowedValues = (component.values || [])
    .map((option) => option.value)
    .filter((option): option is string => typeof option === 'string');

  if (!allowedValues.includes(value)) {
    return { error: `${label} must be one of the allowed values` };
  }

  return { value };
}

function validateRadioComponent(
  component: CamundaRadioComponent,
  rawValue: unknown
): { value?: string; error?: string } {
  return validateChoiceComponent(component, rawValue);
}

function validateChecklistComponent(
  component: CamundaChecklistComponent,
  rawValue: unknown
): { value?: string[]; error?: string } {
  const value = normalizeChecklist(rawValue);
  const label = componentLabel(component);

  if (component.validate?.required && value.length === 0) {
    return { error: `${label} requires at least one selection` };
  }

  if (value.length === 0) {
    return { value };
  }

  const allowedValues = (component.values || [])
    .map((option) => option.value)
    .filter((option): option is string => typeof option === 'string');

  const invalidValues = value.filter((item) => !allowedValues.includes(item));
  if (invalidValues.length > 0) {
    return { error: `${label} contains an unsupported selection` };
  }

  return { value };
}

function validateCheckboxComponent(
  component: CamundaCheckboxComponent,
  rawValue: unknown
): { value?: boolean; error?: string } {
  const value = normalizeBoolean(rawValue);
  const label = componentLabel(component);

  if (component.validate?.required && !value) {
    return { error: `${label} must be checked` };
  }

  return { value };
}

function validateDatetimeComponent(
  component: CamundaDatetimeComponent,
  rawValue: unknown
): { value?: string; error?: string } {
  return validateTextLikeComponent(component, rawValue);
}

export function parseCamundaFormSchema(schema: string | Record<string, unknown>): CamundaFormSchema {
  const raw = typeof schema === 'string' ? JSON.parse(schema) as unknown : schema;
  if (!isRecord(raw)) {
    throw new Error('Camunda form schema is invalid');
  }

  const components = Array.isArray(raw.components)
    ? raw.components.filter(isRenderableComponent)
    : [];

  return {
    id: typeof raw.id === 'string' ? raw.id : undefined,
    type: typeof raw.type === 'string' ? raw.type : undefined,
    components,
  };
}

export function createInitialStateFromCamundaForm(schema: CamundaFormSchema): CamundaFormState {
  return schema.components.reduce<CamundaFormState>((state, component) => {
    if (!hasComponentKey(component) || isComponentHidden(component, state)) {
      return state;
    }

    state[component.key] = normalizeFormValue(component, component.defaultValue);
    return state;
  }, {});
}

export function applySessionDefaultsToCamundaForm(
  state: CamundaFormState,
  schema: CamundaFormSchema,
  user: SessionUser
): CamundaFormState {
  const nextState = { ...state };

  for (const component of schema.components) {
    if (!hasComponentKey(component) || isComponentHidden(component, nextState) || hasMeaningfulValue(nextState[component.key])) {
      continue;
    }

    const userKey = AUTO_FILL_FIELD_MAP[component.key];
    if (!userKey) {
      continue;
    }

    nextState[component.key] = normalizeFormValue(component, user[userKey]);
  }

  return nextState;
}

export function applyVariablesToCamundaForm(
  state: CamundaFormState,
  schema: CamundaFormSchema,
  variables: Record<string, unknown>
): CamundaFormState {
  const nextState = { ...state };

  for (const component of schema.components) {
    if (
      !hasComponentKey(component) ||
      isComponentHidden(component, { ...nextState, ...variables }) ||
      !Object.prototype.hasOwnProperty.call(variables, component.key)
    ) {
      continue;
    }

    nextState[component.key] = normalizeFormValue(component, variables[component.key]);
  }

  return nextState;
}

export function validateCamundaFormPayload(
  schema: CamundaFormSchema,
  payload: unknown
): CamundaFormValidationResult {
  const record = isRecord(payload) ? payload : {};
  const errors: CamundaFormValidationIssue[] = [];
  const data: Record<string, unknown> = {};

  for (const component of schema.components) {
    if (!hasComponentKey(component) || isComponentHidden(component, record) || component.readonly) {
      continue;
    }

    if (component.type === 'separator' || component.type === 'text') {
      continue;
    }

    const rawValue = record[component.key];
    const result =
      component.type === 'checkbox'
        ? validateCheckboxComponent(component, rawValue)
        : component.type === 'radio'
          ? validateRadioComponent(component, rawValue)
          : component.type === 'checklist'
            ? validateChecklistComponent(component, rawValue)
          : component.type === 'datetime'
            ? validateDatetimeComponent(component, rawValue)
            : component.type === 'textarea'
              ? validateTextareaComponent(component, rawValue)
              : component.type === 'number'
                ? validateNumberComponent(component, rawValue)
                : component.type === 'select'
                  ? validateSelectComponent(component, rawValue)
                  : component.type === 'textfield'
                    ? validateTextComponent(component, rawValue)
                    : { value: normalizeString(rawValue) };

    if (result.error) {
      errors.push({ field: component.key, message: result.error });
      continue;
    }

    if ('value' in result) {
      data[component.key] = result.value;
    }
  }

  if (errors.length > 0) {
    return { errors };
  }

  return { data, errors: [] };
}

export function camundaComponentInputType(component: CamundaFormComponent): string {
  if (component.type === 'number') {
    return 'number';
  }

  if (component.type === 'checkbox') {
    return 'checkbox';
  }

  if (component.type === 'radio') {
    return 'radio';
  }

  if (component.type === 'checklist') {
    return 'checklist';
  }

  if (component.type === 'datetime') {
    return 'datetime-local';
  }

  if (component.type === 'textarea') {
    return 'textarea';
  }

  if (component.type === 'select') {
    return 'select';
  }

  return component.type === 'textfield' ? textInputType(component) : 'text';
}
