import features from './features.js';

const KEY = 'pg.metrics-v1';

export function track(event) {
  if (!features.metrics || typeof window === 'undefined') return;
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) || '{}');
    raw[event] = (Number(raw[event]) || 0) + 1;
    window.localStorage.setItem(KEY, JSON.stringify(raw));
  } catch {
    // Counters are anonymous and never block the app.
  }
}
