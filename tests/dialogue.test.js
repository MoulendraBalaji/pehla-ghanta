import { describe, expect, it } from 'vitest';
import { createInitialState, dialogueReducer } from '../src/shared/dialogue.js';
import { composeAll } from '../src/shared/compose.js';

const facts = {
  amount: 2500,
  when: { label: '40 minutes ago', at: null },
  bank: 'ICICI Bank',
  ref: null,
  scammer: null,
  scamType: 'collect_request',
};

describe('dialogue reducer', () => {
  it('starts on GREET and moves to the first question', () => {
    const next = dialogueReducer(createInitialState(1000), { type: 'GREET', startedAt: 1000 });
    expect(next.phase).toBe('ASK');
    expect(next.current).toBe('amount');
  });

  it('fills the current field on STORY and asks the next one', () => {
    let state = dialogueReducer(createInitialState(1000), { type: 'GREET', startedAt: 1000 });
    state = dialogueReducer(state, { type: 'STORY', facts: { amount: 2500 } });
    expect(state.fields.amount).toBe(2500);
    expect(state.current).toBe('when');
  });

  it('marks a skipped field as pending and advances', () => {
    let state = dialogueReducer(createInitialState(1000), { type: 'GREET', startedAt: 1000 });
    state = dialogueReducer(state, { type: 'STORY', skip: true });
    expect(state.fields.amount).toBe('pending');
    expect(state.current).toBe('when');
  });

  it('lets ASK jump back to a specific field', () => {
    const state = dialogueReducer(createInitialState(1000), { type: 'ASK', field: 'ref' });
    expect(state.current).toBe('ref');
    expect(state.phase).toBe('ASK');
  });

  it('reaches CONFIRM when no field is missing', () => {
    let state = dialogueReducer(createInitialState(1000, { fields: { ...facts, ref: '123456789', scammer: 'a@ybl' } }), {
      type: 'GREET',
    });
    state = dialogueReducer(state, { type: 'CONFIRM' });
    expect(state.phase).toBe('CONFIRM');
  });

  it('moves to RESULTS and back to CONFIRM', () => {
    const state = dialogueReducer(createInitialState(1000), { type: 'RESULTS' });
    expect(state.phase).toBe('RESULTS');
    expect(dialogueReducer(state, { type: 'CONFIRM' }).phase).toBe('CONFIRM');
  });

  it('resets everything', () => {
    const state = dialogueReducer(createInitialState(1000, { fields: facts }), { type: 'RESET', startedAt: 2000 });
    expect(state.fields.amount).toBeNull();
    expect(state.startedAt).toBe(2000);
    expect(state.phase).toBe('GREET');
  });

  it('caps payment additions at storage time through the reducer', () => {
    let state = createInitialState(1000);
    for (let i = 0; i < 12; i += 1) {
      state = dialogueReducer(state, { type: 'ADD_PAYMENT', payment: { id: i, amount: i + 1 } });
    }
    expect(state.payments).toHaveLength(10);
  });
});

describe('compose with pending values', () => {
  it('writes pending for every missing value in English', () => {
    const texts = composeAll({ amount: null, when: null, bank: null, ref: null, scammer: null, scamType: 'other' }, 'en');
    expect(texts.call1930).toContain('pending');
    expect(texts.bankFreeze).toContain('pending');
    expect(texts.portalComplaint).toContain('pending');
  });

  it('writes pending for every missing value in Hindi', () => {
    const texts = composeAll({ amount: null, when: null, bank: null, ref: null, scammer: null, scamType: 'other' }, 'hi');
    expect(texts.call1930).toContain('लंबित');
    expect(texts.bankFreeze).toContain('लंबित');
  });

  it('includes 1930 and the cybercrime portal in the three outputs', () => {
    const texts = composeAll({ ...facts, ref: '123456789', scammer: 'a@ybl' }, 'en');
    expect(texts.call1930).toContain('1930');
    expect(texts.bankFreeze.toLowerCase()).toContain('fraudulent');
    expect(texts.portalComplaint).toContain('cybercrime.gov.in');
  });

  it('never promises recovery', () => {
    const texts = composeAll({ ...facts, ref: '123456789', scammer: 'a@ybl' }, 'en');
    const all = `${texts.call1930} ${texts.bankFreeze} ${texts.portalComplaint}`;
    expect(all).not.toMatch(/guarantee|will recover|refund assured/i);
    expect(all).not.toContain('We cannot');
  });
});
