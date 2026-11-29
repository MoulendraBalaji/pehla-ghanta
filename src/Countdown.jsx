import React, { useEffect, useRef, useState } from 'react';
import { GOLDEN_HOUR_MS, pad, timeLeft } from './countdown.js';
import { t } from './shared/strings.js';

const CIRCUMFERENCE = 2 * Math.PI * 52;

function levelFor(remaining) {
  if (remaining.expired || remaining.totalMs < 10 * 60_000) return 'critical';
  if (remaining.totalMs < 30 * 60_000) return 'hot';
  if (remaining.totalMs < 60 * 60_000) return 'warn';
  return 'calm';
}

export default function Countdown({ startedAt, lang = 'en' }) {
  const [now, setNow] = useState(() => Date.now());
  const lastMinute = useRef(null);
  const interval = useRef(null);

  useEffect(() => {
    const stop = () => {
      try {
        if (interval.current) window.clearInterval(interval.current);
      } catch {
        // Nothing to stop.
      }
      interval.current = null;
    };
    const tick = () => setNow(Date.now());
    const start = () => {
      stop();
      try {
        interval.current = window.setInterval(tick, 1000);
      } catch {
        // A missing timer API leaves the last computed time on screen.
      }
      tick();
    };
    const onVisibility = () => {
      if (document.hidden) stop();
      else start();
    };
    start();
    try {
      document.addEventListener('visibilitychange', onVisibility);
    } catch {
      // The timer still runs without visibility events.
    }
    return () => {
      stop();
      try {
        document.removeEventListener('visibilitychange', onVisibility);
      } catch {
        // Nothing to remove.
      }
    };
  }, [startedAt]);

  const remaining = timeLeft(startedAt, now);
  const level = levelFor(remaining);

  useEffect(() => {
    try {
      const root = document.documentElement;
      root.dataset.level = level;
      return () => {
        if (root.dataset.level === level) delete root.dataset.level;
      };
    } catch {
      return undefined;
    }
  }, [level]);

  useEffect(() => {
    if (!startedAt) {
      lastMinute.current = null;
      return;
    }
    const minutes = remaining.expired ? 0 : remaining.minutes;
    const milestone = remaining.expired || minutes % 10 === 0 || minutes === 5 || minutes === 1;
    if (!milestone || lastMinute.current === minutes) return;
    lastMinute.current = minutes;
    // The live region lives in this component; no parent re-render is needed.
    try {
      const region = document.getElementById('countdown-sr');
      if (region) region.textContent = t(lang, 'countdownSr').replace('{minutes}', String(minutes));
    } catch {
      // Screen-reader nudges are an enhancement.
    }
  }, [remaining.expired, remaining.minutes, startedAt, lang]);

  const fraction = Math.max(0, Math.min(1, remaining.totalMs / GOLDEN_HOUR_MS));
  const dashOffset = CIRCUMFERENCE * (1 - fraction);

  return (
    <section className="countdown" role="timer" aria-live="off" data-level={level}>
      <div className="countdown-ring" aria-hidden="true">
        <svg viewBox="0 0 120 120" className="countdown-svg" focusable="false">
          <circle className="ring-track" cx="60" cy="60" r="52" />
          <circle
            className="ring-progress"
            cx="60"
            cy="60"
            r="52"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <span className="countdown-value">
          {remaining.expired ? (
            <span className="countdown-digits done">{t(lang, 'countdownDone')}</span>
          ) : (
            <>
              <span className="countdown-digits">{pad(remaining.hours)}:{pad(remaining.minutes)}</span>
              <span className="countdown-seconds" key={remaining.seconds}>:{pad(remaining.seconds)}</span>
            </>
          )}
        </span>
      </div>
      <div className="countdown-copy">
        <p className="countdown-label">{t(lang, 'firstHour')}</p>
        <p className="fineprint">{t(lang, 'frameNote')}</p>
      </div>
      <p id="countdown-sr" className="sr-only" aria-live="polite" aria-atomic="true" />
    </section>
  );
}
