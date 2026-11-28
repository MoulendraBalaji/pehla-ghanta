// Every P1/P2 capability is a flag. Turn one off here if it misbehaves.
// Override locally with ?flags=design:1,whisper:0 or localStorage key pg.flags.
import { STRINGS } from './shared/strings.js';

const defaults = Object.freeze({
  design: true,
  whisperMode: true,
  voiceLoop: true,
  multiPayment: true,
  telugu: false,
  tamil: false,
  factFlight: true,
  sunWipe: false,
  journey: true,
  whatsapp: true,
  bellTone: true,
  llm: false,
  metrics: false,
});

function readOverrides() {
  if (typeof window === 'undefined') return {};
  const out = {};
  try {
    const query = new URLSearchParams(window.location.search).get('flags');
    if (query) {
      for (const pair of query.split(',')) {
        const [name, raw] = pair.split(':');
        if (name in defaults) out[name] = raw !== '0' && raw !== 'false';
      }
    }
    const stored = JSON.parse(window.localStorage.getItem('pg.flags') || '{}');
    for (const [name, value] of Object.entries(stored)) {
      if (name in defaults) out[name] = Boolean(value);
    }
  } catch {
    // Flags are an enhancement; a broken override must never break startup.
  }
  return out;
}

export const features = Object.freeze({ ...defaults, ...readOverrides() });

function hasCompleteStrings(lang) {
  const table = STRINGS[lang];
  if (!table) return false;
  return Object.keys(STRINGS.en).every(
    (key) => typeof table[key] === 'string' && table[key].length > 0,
  );
}

export const enabledLanguages = Object.freeze([
  ...['en', 'hi'].filter(hasCompleteStrings),
  ...(features.telugu && hasCompleteStrings('te') ? ['te'] : []),
  ...(features.tamil && hasCompleteStrings('ta') ? ['ta'] : []),
]);

export default features;
