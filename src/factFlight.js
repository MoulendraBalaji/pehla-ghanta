import features from './features.js';

const FIELD_LABELS = Object.freeze({
  amount: '₹',
  when: 'when',
  bank: 'bank',
  ref: 'ref',
  scammer: 'scammer',
});

function prefersReducedMotion() {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function flyFacts(fields, source, target) {
  if (!features.factFlight || !source || !target || prefersReducedMotion()) return;
  if (typeof Element === 'undefined' || typeof Element.prototype.animate !== 'function') return;

  const from = source.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  const entries = Object.keys(FIELD_LABELS).filter((key) => {
    const value = fields?.[key];
    return value !== null && value !== undefined && value !== '' && value !== 'pending';
  });

  entries.forEach((key, index) => {
    const chip = document.createElement('span');
    chip.textContent = FIELD_LABELS[key];
    chip.className = 'fact-chip';
    chip.style.left = `${from.left + 24 + index * 12}px`;
    chip.style.top = `${from.top + 48}px`;
    document.body.appendChild(chip);

    const dx = to.left - from.left - 24 - index * 12;
    const dy = to.top - from.top + 12 + index * 8;
    const animation = chip.animate(
      [
        { transform: 'translate(0, 0) scale(1)', opacity: 0.95 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.7)`, opacity: 0 },
      ],
      { duration: 460, delay: index * 55, easing: 'ease-out', fill: 'forwards' },
    );
    animation.finished.then(() => chip.remove()).catch(() => chip.remove());
  });
}
