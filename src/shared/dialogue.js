import { extractFacts, firstMissing, mergeFields } from './engine.js';
import { emptyFields, FIELD_ORDER } from './schema.js';

export const QUESTION_KEYS = Object.freeze({
  amount: 'amountQuestion',
  when: 'whenQuestion',
  bank: 'bankQuestion',
  ref: 'refQuestion',
  scammer: 'scammerQuestion',
});

export function createInitialState(startedAt = Date.now(), saved = null) {
  const base = {
    phase: 'GREET',
    startedAt,
    fields: emptyFields(),
    current: null,
    warnings: [],
    redacted: false,
    payments: [],
  };
  if (!saved || typeof saved !== 'object') return base;
  return {
    ...base,
    phase: ['GREET', 'ASK', 'CONFIRM', 'RESULTS'].includes(saved.phase) ? saved.phase : 'ASK',
    startedAt: Number(saved.startedAt) || startedAt,
    fields: { ...base.fields, ...(saved.fields || {}) },
    current: FIELD_ORDER.includes(saved.current) ? saved.current : firstMissing(saved.fields || base.fields),
    warnings: Array.isArray(saved.warnings) ? [...new Set(saved.warnings)] : [],
    redacted: Boolean(saved.redacted),
    payments: Array.isArray(saved.payments) ? saved.payments.slice(0, 10) : [],
  };
}

function addWarnings(existing, incoming = [], extra = []) {
  return [...new Set([...(existing || []), ...incoming, ...extra])];
}

function nextPhase(fields) {
  const next = firstMissing(fields);
  return { current: next, phase: next ? 'ASK' : 'CONFIRM' };
}

export function dialogueReducer(state, action) {
  switch (action.type) {
    case 'GREET':
      return {
        ...state,
        phase: 'ASK',
        startedAt: Number(action.startedAt) || state.startedAt || Date.now(),
        current: firstMissing(state.fields),
      };

    case 'ASK': {
      const field = FIELD_ORDER.includes(action.field) ? action.field : firstMissing(state.fields);
      return { ...state, phase: 'ASK', current: field };
    }

    case 'STORY': {
      const target = FIELD_ORDER.includes(action.field) ? action.field : state.current;
      let fields = { ...state.fields };
      let warnings = state.warnings;
      let redacted = state.redacted;

      if (action.facts) {
        fields = mergeFields(fields, action.facts);
      } else if (action.text && action.text.trim()) {
        const extraction = extractFacts(action.text, { now: action.now || new Date() });
        fields = mergeFields(fields, extraction.fields);
        warnings = addWarnings(warnings, extraction.warnings, action.warnings);
        redacted = redacted || extraction.redacted || Boolean(action.redacted);
      } else if (action.warnings?.length) {
        warnings = addWarnings(warnings, action.warnings);
      }

      if (action.skip && target) fields = { ...fields, [target]: 'pending' };
      const { current, phase } = nextPhase(fields);
      return { ...state, fields, warnings, redacted, current, phase };
    }

    case 'CONFIRM':
      return { ...state, phase: 'CONFIRM', current: null };

    case 'RESULTS':
      return { ...state, phase: 'RESULTS', current: null };

    case 'ADD_PAYMENT':
      return {
        ...state,
        payments: [...state.payments, action.payment].slice(0, 10),
      };

    case 'RESET':
      return createInitialState(action.startedAt || Date.now());

    default:
      return state;
  }
}

export default dialogueReducer;
