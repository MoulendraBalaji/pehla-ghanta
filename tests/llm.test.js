import { describe, expect, it } from 'vitest';
import { mergeLlmPatch } from '../server/llmUtils.js';

const empty = { amount: null, when: null, bank: null, ref: null, scammer: null, scamType: 'other' };
const transcript = 'HDFC bank se 412345678901 ka payment hua';

describe('LLM patch guard', () => {
  it('fills only a null non-numeric field when the value is grounded', () => {
    const next = mergeLlmPatch(empty, { bank: 'HDFC Bank' }, transcript);
    expect(next.bank).toBe('HDFC Bank');
    expect(next.amount).toBeNull();
    expect(next.when).toBeNull();
  });

  it('accepts a reference whose digits appear in the transcript', () => {
    const next = mergeLlmPatch(empty, { ref: '412345678901' }, transcript);
    expect(next.ref).toBe('412345678901');
  });

  it('rejects a number the speaker never said', () => {
    const next = mergeLlmPatch(empty, { ref: '999999999999' }, transcript);
    expect(next.ref).toBeNull();
  });

  it('rejects a fragment of a longer transcript number', () => {
    const next = mergeLlmPatch(empty, { ref: '1234' }, transcript);
    expect(next.ref).toBeNull();
  });

  it('never fills a numeric field', () => {
    const next = mergeLlmPatch(empty, { bank: 'HDFC Bank' }, transcript);
    expect(next.amount).toBeNull();
  });

  it('never overwrites a field the engine already found', () => {
    const current = { ...empty, bank: 'ICICI Bank' };
    expect(mergeLlmPatch(current, { bank: 'HDFC Bank' }, transcript).bank).toBe('ICICI Bank');
  });

  it('ignores invalid scam types and unknown keys', () => {
    const next = mergeLlmPatch(empty, { bank: 'HDFC Bank', scamType: 'lottery', amount: 500 }, transcript);
    expect(next.scamType).toBe('other');
    expect(next.amount).toBeNull();
  });
});
