const KEY = 'pehla-ghanta-case-v1';
const DAY_MS = 24 * 60 * 60 * 1000;
let memory = null;

export function loadCase() {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return memory;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.savedAt !== 'number') return null;
    if (Date.now() - parsed.savedAt > DAY_MS) {
      window.localStorage.removeItem(KEY);
      memory = null;
      return null;
    }
    memory = parsed.value || null;
    return memory;
  } catch {
    return memory;
  }
}

export function saveCase(value) {
  memory = value;
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ savedAt: Date.now(), value }));
    return true;
  } catch {
    return false;
  }
}

export function clearCase() {
  memory = null;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // In-memory fallback is already cleared.
  }
}
