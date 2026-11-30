import { FIELD_ORDER } from './shared/schema.js';
import { formatWhenValue } from './shared/compose.js';
import { t } from './shared/strings.js';

const LABEL_KEYS = Object.freeze({
  amount: 'fieldAmount',
  when: 'fieldWhen',
  bank: 'fieldBank',
  ref: 'fieldRef',
  scammer: 'fieldScammer',
});

export function stepValue(value, lang = 'en', field = '') {
  if (value === null || value === undefined || value === '') return t(lang, 'pending');
  if (value === 'pending') return t(lang, 'skippedState');
  if (typeof value === 'object') return formatWhenValue(value, lang);
  if (field === 'amount') return `₹${Number(value).toLocaleString('en-IN')}`;
  return String(value);
}

export function hasValue(value) {
  if (value === null || value === undefined || value === '' || value === 'pending') return false;
  if (typeof value === 'object') return Boolean(value.label || value.at);
  return true;
}

// Stable ids let the UI persist progress even after the user edits a field.
export function buildFillSteps(fields = {}, payments = [], lang = 'en') {
  const steps = FIELD_ORDER.map((field) => ({
    id: field,
    kind: 'field',
    field,
    label: t(lang, LABEL_KEYS[field]),
    value: stepValue(fields[field], lang, field),
    pending: !hasValue(fields[field]),
  }));

  const amounts = (Array.isArray(payments) ? payments : [])
    .map((payment) => Number(payment?.amount) || 0)
    .filter((amount) => amount > 0);
  if (amounts.length) {
    steps.push({
      id: 'payments',
      kind: 'total',
      label: t(lang, 'paymentTotal'),
      value: `₹${amounts.reduce((sum, amount) => sum + amount, 0).toLocaleString('en-IN')}`,
      detail: `${amounts.length} ×`,
      pending: false,
    });
  }
  steps.push({ id: 'note', kind: 'note', label: t(lang, 'fillNote'), value: '', pending: false });
  return steps;
}

export function stepIds(steps = []) {
  return steps.filter((step) => step.kind !== 'note').map((step) => step.id);
}
