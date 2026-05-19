'use client';

import { Loader2 } from 'lucide-react';

import {
  camundaComponentInputType,
  isComponentHidden,
  type CamundaFormSchema,
  type CamundaFormState,
  type CamundaFormValue,
  type CamundaFormComponent,
} from '@/lib/camunda-form';

interface DynamicCamundaFormProps {
  schema: CamundaFormSchema;
  formData: CamundaFormState;
  isSubmitting?: boolean;
  isDisabled?: boolean;
  showSubmitButton?: boolean;
  submitLabel?: string;
  submittingLabel?: string;
  onFieldChange: (key: string, value: CamundaFormValue) => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
}

function componentColumnClass(component: CamundaFormComponent): string {
  const columns = component.layout?.columns;
  if (columns == null) {
    return 'col-span-2';
  }

  return columns > 8 ? 'col-span-2' : 'col-span-1';
}

function renderField(
  component: CamundaFormComponent,
  value: CamundaFormValue,
  isDisabled: boolean,
  onChange: (key: string, value: CamundaFormValue) => void
) {
  if (!component.key) {
    return null;
  }

  const inputType = camundaComponentInputType(component);
  const isReadOnly = Boolean(component.readonly);
  const disabled = isDisabled || isReadOnly;

  if (component.type === 'select') {
    return (
      <select
        required={Boolean(component.validate?.required)}
        value={typeof value === 'string' ? value : ''}
        disabled={disabled}
        onChange={(e) => onChange(component.key!, e.target.value)}
        className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
      >
        {(component.values || []).map((option) => (
          <option key={option.value || option.label} value={option.value || ''}>
            {option.label || option.value}
          </option>
        ))}
      </select>
    );
  }

  if (component.type === 'textarea') {
    return (
      <textarea
        required={Boolean(component.validate?.required)}
        value={typeof value === 'string' ? value : ''}
        readOnly={isReadOnly}
        disabled={disabled}
        onChange={(e) => onChange(component.key!, e.target.value)}
        className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none min-h-28"
        placeholder={component.label}
      />
    );
  }

  if (component.type === 'checkbox') {
    return (
      <label className="flex items-center gap-3 rounded-lg border px-3 py-2">
        <input
          type="checkbox"
          checked={value === true}
          disabled={disabled}
          onChange={(e) => onChange(component.key!, e.target.checked)}
          className="h-4 w-4"
        />
        <span className="text-sm text-slate-700">{component.label || component.key}</span>
      </label>
    );
  }

  if (component.type === 'radio') {
    return (
      <div className="space-y-2 rounded-lg border px-3 py-3">
        {(component.values || []).map((option) => {
          const optionValue = option.value || '';
          return (
            <label key={optionValue || option.label} className="flex items-center gap-3 text-sm text-slate-700">
              <input
                type="radio"
                name={component.key}
                value={optionValue}
                checked={value === optionValue}
                disabled={disabled}
                onChange={(e) => onChange(component.key!, e.target.value)}
              />
              <span>{option.label || optionValue}</span>
            </label>
          );
        })}
      </div>
    );
  }

  if (component.type === 'checklist') {
    const selectedValues = Array.isArray(value) ? value : [];

    return (
      <div className="space-y-2 rounded-lg border px-3 py-3">
        {(component.values || []).map((option) => {
          const optionValue = option.value || '';
          const checked = selectedValues.includes(optionValue);
          return (
            <label key={optionValue || option.label} className="flex items-center gap-3 text-sm text-slate-700">
              <input
                type="checkbox"
                value={optionValue}
                checked={checked}
                disabled={disabled}
                onChange={(e) => {
                  const nextValues = e.target.checked
                    ? [...selectedValues, optionValue]
                    : selectedValues.filter((candidate) => candidate !== optionValue);
                  onChange(component.key!, nextValues);
                }}
              />
              <span>{option.label || optionValue}</span>
            </label>
          );
        })}
      </div>
    );
  }

  const minLength =
    component.type === 'textfield' && component.validate?.minLength !== undefined
      ? Number(component.validate.minLength)
      : undefined;
  const maxLength =
    component.type === 'textfield' && component.validate?.maxLength !== undefined
      ? Number(component.validate.maxLength)
      : undefined;
  const min =
    component.type === 'number' && component.validate?.min !== undefined
      ? Number(component.validate.min)
      : undefined;
  const max =
    component.type === 'number' && component.validate?.max !== undefined
      ? Number(component.validate.max)
      : undefined;

  return (
    <input
      type={inputType}
      required={Boolean(component.validate?.required)}
      readOnly={isReadOnly}
      disabled={disabled}
      min={min}
      max={max}
      minLength={minLength}
      maxLength={maxLength}
      pattern={component.type === 'textfield' ? component.validate?.pattern : undefined}
      value={typeof value === 'string' ? value : ''}
      onChange={(e) => onChange(component.key!, e.target.value)}
      className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
      placeholder={component.label}
    />
  );
}

function renderStaticComponent(component: CamundaFormComponent) {
  if (component.type === 'separator') {
    return <hr className="border-slate-200" />;
  }

  if (component.type === 'text') {
    const text = component.text?.trim() || component.label?.trim() || '';
    if (!text) {
      return null;
    }

    if (text.startsWith('# ')) {
      return <h3 className="text-lg font-semibold text-slate-900">{text.slice(2)}</h3>;
    }

    return <p className="text-sm text-slate-700 whitespace-pre-wrap">{text}</p>;
  }

  return null;
}

export function DynamicCamundaForm({
  schema,
  formData,
  isSubmitting = false,
  isDisabled = false,
  showSubmitButton = true,
  submitLabel = 'Submit',
  submittingLabel = 'Submitting...',
  onFieldChange,
  onSubmit,
}: DynamicCamundaFormProps) {
  const visibleComponents = schema.components.filter((component) => !isComponentHidden(component, formData));

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        {visibleComponents.map((component, index) => (
            <div
              key={component.id || component.key || `${component.type}-${index}`}
              className={componentColumnClass(component)}
            >
              {(component.type === 'separator' || component.type === 'text') ? (
                renderStaticComponent(component)
              ) : (
                <>
              {component.type !== 'checkbox' && (
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {component.label || component.key}
                </label>
              )}
              {renderField(component, formData[component.key || ''] ?? '', isDisabled, onFieldChange)}
                </>
              )}
            </div>
          ))}
      </div>

      {showSubmitButton && (
        <button
          type="submit"
          disabled={isSubmitting || isDisabled}
          className="w-full py-3 px-4 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              {submittingLabel}
            </>
          ) : (
            submitLabel
          )}
        </button>
      )}
    </form>
  );
}
