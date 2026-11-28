import { flushSync } from 'react-dom';
import features from './features.js';

export function prefersReducedMotion() {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function withSunWipe(update) {
  if (!features.sunWipe || prefersReducedMotion() || typeof document === 'undefined') return update();
  if (typeof document.startViewTransition !== 'function') return update();

  let started = false;
  try {
    return document.startViewTransition(() => {
      started = true;
      flushSync(update);
    });
  } catch {
    if (!started) return update();
    return undefined;
  }
}
