import React from 'react';

const CYCLE_MS = 3 * 60 * 60 * 1000;

export default function GoldenHourSky({ now = Date.now(), startedAt = now }) {
  const current = Number.isFinite(now) ? now : Date.now();
  const start = Number.isFinite(startedAt) ? startedAt : current;
  const elapsed = Math.min(CYCLE_MS, Math.max(0, current - start));
  const progress = elapsed / CYCLE_MS;
  const dusk = progress >= 1;
  const x = 20 + 400 * progress;
  const y = 130 - 105 * Math.sin(Math.PI * progress);

  return (
    <div className="sky" aria-hidden="true">
      <div className="sky-layer sky-gold" style={{ opacity: dusk ? 0 : 1 }} />
      <div className="sky-layer sky-dusk" style={{ opacity: dusk ? 1 : 0 }} />
      <svg className="sun-arc" viewBox="0 0 440 160" preserveAspectRatio="none" focusable="false">
        <path d="M20 130 Q220 -10 420 130" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
        <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
          <circle r="26" fill="rgba(232,137,43,0.18)" />
          <circle r="15" fill="#E8892B" />
        </g>
      </svg>
    </div>
  );
}
