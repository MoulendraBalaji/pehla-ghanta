import { extractFacts, firstMissing, mergeFields, redact } from './engine.js';
import { emptyFields, FIELD_ORDER } from './schema.js';

export const QUESTION_KEYS = Object.freeze({
  amount: 'amountQuestion',
  when: 'whenQuestion',
  bank: 'bankQuestion',
  ref: 'refQuestion',
  scammer: 'scammerQuestion',
});

export function tidy(input) {
  return String(input ?? '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:.!?\-–—]+|[\s,;:.!?\-–—]+$/g, '')
    .trim();
}

export const SKIP_PHRASES = Object.freeze([
  'skip', 'skip for now', 'chhod do', 'chhodo', 'chhod dijiye',
  'pata nahi', 'pata nahin', 'nahi pata', 'nahin pata', 'malum nahi', 'malum nahin',
  "i don't know", 'i dont know', 'dont know', 'no idea', 'not sure',
  'no', 'nope', 'na', 'nahi', 'nahin', 'nahi hai',
  'स्किप', 'छोड़ दो', 'छोड़ दें', 'नहीं पता', 'पता नहीं', 'पता नहीं है', 'मालूम नहीं',
  'नहीं', 'ना', 'नहीं है',
]);

export const YES_PHRASES = Object.freeze([
  'yes', 'yes please', 'haan', 'ha', 'हाँ', 'हां', 'हाँ जी', 'हां जी',
  'haan ji', 'haanji', 'ji haan', 'ji', 'sahi', 'sahi hai', 'सही', 'सही है', 'जी',
  'avunu', 'అవును', 'సరే', 'aam', 'ஆம்', 'சரி',
  'correct', 'that sounds right', 'theek hai', 'ठीक है', 'ok', 'okay', 'ओके',
]);

const SKIP_SET = new Set(SKIP_PHRASES.map((phrase) => tidy(phrase).toLowerCase()));
const YES_SET = new Set(YES_PHRASES.map((phrase) => tidy(phrase).toLowerCase()));

export function isSkipPhrase(input) {
  return SKIP_SET.has(tidy(input).toLowerCase());
}

export function isYesPhrase(input) {
  return YES_SET.has(tidy(input).toLowerCase());
}

function tidyRef(text) {
  return tidy(text)
    .replace(/^(?:(?:upi|txn|transaction|reference|ref|रिफरेंस|रिफ)\s*){0,2}(?:number|no\.?|id)?\s*[:\-]?\s*/i, '')
    .replace(/\s+/g, '');
}

function looksLikeRef(value, raw) {
  return /\d/.test(value)
    && /^[A-Za-z0-9._:-]{6,40}$/.test(value)
    && raw.split(/\s+/).length <= 4;
}

function normalizePayments(saved) {
  if (!Array.isArray(saved)) return [];
  return saved
    .map((payment, index) => ({ payment, index }))
    .filter(({ payment }) => payment && typeof payment === 'object'
      && Number.isFinite(Number(payment.amount)) && Number(payment.amount) >= 0)
    .slice(0, 10)
    .map(({ payment, index }) => ({ id: payment.id ?? index, amount: Number(payment.amount) }));
}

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
    payments: normalizePayments(saved.payments),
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
      const rawText = action.text ? tidy(action.text) : '';
      const safe = rawText ? redact(rawText) : { text: rawText, changed: false, warnings: [] };
      const safeText = tidy(safe.text);
      const shortAnswer = safeText.split(/\s+/).length <= 6;
      const blockedAadhaar = warnings.includes('aadhaar_ignored')
        && /(?<!\d)(?:\d[\s-]*){12}(?!\d)/.test(safeText);

      if (safe.changed || action.redacted) redacted = true;
      if (safe.changed) {
        warnings = addWarnings(warnings, safe.warnings, action.warnings);
      } else if (action.warnings?.length) {
        warnings = addWarnings(warnings, action.warnings);
      }

      if (action.skip || isSkipPhrase(safeText)) {
        if (target) fields = { ...fields, [target]: 'pending' };
        const { current, phase } = nextPhase(fields);
        return { ...state, fields, warnings, redacted, current, phase };
      }

      if (isYesPhrase(safeText)) {
        if (state.phase === 'CONFIRM') {
          return { ...state, phase: 'RESULTS', current: null, warnings, redacted };
        }
        const { current, phase } = nextPhase(fields);
        return { ...state, warnings, redacted, current, phase };
      }

      if (action.facts) {
        fields = mergeFields(fields, action.facts);
      } else if (safeText) {
        const extraction = extractFacts(safeText, { now: action.now || new Date() });
        fields = mergeFields(fields, extraction.fields);
        warnings = addWarnings(warnings, extraction.warnings, action.warnings);
        redacted = redacted || extraction.redacted || Boolean(action.redacted);
      }

      // Short free-text answers must survive when the extractor cannot name
      // them: "Saraswat Co-operative Bank", "morning around eight", or an
      // alphanumeric transaction reference are all valid answers. Long rambles
      // are not stored, so the same question is asked again.
      if (target && safeText && shortAnswer && !blockedAadhaar) {
        const missing = fields[target] === null || fields[target] === undefined || fields[target] === '';
        if (missing) {
          if (target === 'when') {
            fields.when = { label: safeText, at: null };
          } else if (target === 'amount') {
            const numeric = safeText.replace(/,/g, '');
            if (/^\d+(?:\.\d+)?$/.test(numeric)) fields.amount = Number(numeric);
          } else if (target === 'ref') {
            const refValue = tidyRef(safeText);
            if (looksLikeRef(refValue, safeText)) fields.ref = refValue;
          } else {
            fields[target] = safeText;
          }
        }
        if (!blockedAadhaar && target === 'ref') {
          const refValue = tidyRef(safeText);
          if (looksLikeRef(refValue, safeText)) fields.ref = refValue;
        }
      }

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
        payments: normalizePayments([...state.payments, action.payment]),
      };

    case 'RESET':
      return createInitialState(action.startedAt || Date.now());

    default:
      return state;
  }
}

export default dialogueReducer;
