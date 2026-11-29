// Preferences live in their own keys so an old saved case cannot overwrite them.
const SCALE_KEY = 'pg.textScale';
const QUIET_KEY = 'pg.quietMode';
export const SCALES = Object.freeze(['100', '118', '136']);

function read(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function loadScale() {
  const value = read(SCALE_KEY);
  return SCALES.includes(value) ? value : '100';
}

export function saveScale(value) {
  return SCALES.includes(String(value)) ? write(SCALE_KEY, String(value)) : false;
}

export function loadQuiet() {
  const value = read(QUIET_KEY);
  if (value === '1' || value === 'true') return true;
  if (value === '0' || value === 'false') return false;
  return null;
}

export function saveQuiet(value) {
  return write(QUIET_KEY, value ? '1' : '0');
}

export function clearPrefs() {
  for (const key of [SCALE_KEY, QUIET_KEY]) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Memory-only mode: nothing to clear.
    }
  }
}
