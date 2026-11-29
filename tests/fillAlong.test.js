import { describe, expect, it } from 'vitest';
import { buildFillSteps, hasValue, stepIds, stepValue } from '../src/fillAlong.js';
import { t } from '../src/shared/strings.js';

const fields = {
  amount: 2500,
  when: { label: '40 minutes ago', at: '2026-01-15T11:20:00.000Z' },
  bank: 'ICICI Bank',
  ref: '123456789',
  scammer: 'a@ybl',
  scamType: 'collect_request',
};

describe('fill-along steps', () => {
  it('covers every field plus the portal wording note', () => {
    const steps = buildFillSteps(fields, [], 'en');
    expect(steps.map((step) => step.id)).toEqual(['amount', 'when', 'bank', 'ref', 'scammer', 'note']);
    expect(steps.at(-1)).toMatchObject({ kind: 'note', label: t('en', 'fillNote') });
    expect(steps.every((step) => !step.pending)).toBe(true);
    expect(stepIds(steps)).toEqual(['amount', 'when', 'bank', 'ref', 'scammer']);
  });

  it('shows pending and skipped values in the requested language', () => {
    const steps = buildFillSteps({ ...fields, amount: null, bank: 'pending' }, [], 'hi');
    expect(steps.find((step) => step.id === 'amount').value).toBe(t('hi', 'pending'));
    expect(steps.find((step) => step.id === 'bank').value).toBe(t('hi', 'skippedState'));
    expect(steps.find((step) => step.id === 'bank').pending).toBe(true);
    expect(hasValue('pending')).toBe(false);
    expect(stepValue(2500, 'en', 'amount')).toBe('₹2,500');
  });

  it('adds extra payment totals without changing field ids', () => {
    const before = stepIds(buildFillSteps(fields, [], 'en'));
    const steps = buildFillSteps(fields, [{ amount: 500 }, { amount: 250 }], 'en');
    const total = steps.find((step) => step.id === 'payments');
    expect(total).toMatchObject({ kind: 'total', value: '₹750', detail: '2 ×' });
    expect(stepIds(steps)).toEqual([...before, 'payments']);
    expect(stepIds(buildFillSteps({ ...fields, amount: 1 }, [], 'en'))).toEqual(before);
  });
});
