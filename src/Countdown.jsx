import React, { useEffect, useRef, useState } from 'react';
import { GOLDEN_HOUR_MS, pad, timeLeft } from './countdown.js';
import { t } from './shared/strings.js';

// The tube stays teal through the first hour, crosses amber in the second and
// reaches crimson in the third. Interpolation keeps the drain continuous.
const COLOR_STOPS = [
  { at: 0, rgb: [15, 118, 110] },
  { at: 0.34, rgb: [15, 118, 110] },
  { at: 0.5, rgb: [217, 119, 6] },
  { at: 0.67, rgb: [217, 119, 6] },
  { at: 1, rgb: [185, 28, 28] },
];

function gaugeColor(elapsed) {
  const value = Math.max(0, Math.min(1, elapsed));
  let lower = COLOR_STOPS[0];
  let upper = COLOR_STOPS[COLOR_STOPS.length - 1];
  for (let index = 0; index < COLOR_STOPS.length - 1; index += 1) {
    if (value >= COLOR_STOPS[index].at && value <= COLOR_STOPS[index + 1].at) {
      lower = COLOR_STOPS[index];
      upper = COLOR_STOPS[index + 1];
      break;
    }
  }
  const span = upper.at - lower.at || 1;
  const ratio = (value - lower.at) / span;
  const channels = lower.rgb.map((from, index) => Math.round(from + (upper.rgb[index] - from) * ratio));
  return `rgb(${channels.join(' ')})`;
}

function levelFor(remaining) {
  if (remaining.expired || remaining.totalMs < 10 * 60_000) return 'critical';
  if (remaining.totalMs < 30 * 60_000) return 'hot';
  if (remaining.totalMs < 60 * 60_000) return 'warn';
  return 'calm';
}

function Shimmer() {
  return (
    <svg className="gauge-shimmer" viewBox="0 0 14 36" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path className="wave wave-a" d="M0 9C3 3 5 15 7 9S11 3 14 9V36H0Z" />
      <path className="wave wave-b" d="M0 15C3 9 5 21 7 15S11 9 14 15V36H0Z" />
    </svg>
  );
}

export default function Countdown({ startedAt, lang = 'en', sound = false, toggleSound, onReset }) {
  const [now, setNow] = useState(() => Date.now());
  const [confirmReset, setConfirmReset] = useState(false);
  const lastMinute = useRef(null);
  const interval = useRef(null);
  const confirmTimer = useRef(null);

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

  useEffect(() => () => {
    try {
      window.clearTimeout(confirmTimer.current);
    } catch {
      // Nothing to cancel.
    }
  }, []);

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
    try {
      const region = document.getElementById('countdown-sr');
      if (region) region.textContent = t(lang, 'countdownSr').replace('{minutes}', String(minutes));
    } catch {
      // Screen-reader nudges are an enhancement.
    }
  }, [remaining.expired, remaining.minutes, startedAt, lang]);

  const fraction = Math.max(0, Math.min(1, remaining.totalMs / GOLDEN_HOUR_MS));
  const gaugeStyle = {
    '--gauge-height': `${(fraction * 100).toFixed(2)}%`,
    '--gauge-color': gaugeColor(1 - fraction),
  };

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      try {
        window.clearTimeout(confirmTimer.current);
        confirmTimer.current = window.setTimeout(() => setConfirmReset(false), 3200);
      } catch {
        // Confirmation still works without an auto-cancel timer.
      }
      return;
    }
    try {
      window.clearTimeout(confirmTimer.current);
    } catch {
      // Nothing to cancel.
    }
    setConfirmReset(false);
    onReset?.();
  };

  return (
    <section className="countdown" aria-label={t(lang, 'countdownLabel')} data-level={level} style={gaugeStyle}>
      <div className="gauge gauge-rail" aria-hidden="true">
        <div className="gauge-tube">
          <div className="gauge-fill"><Shimmer /></div>
        </div>
        <div className="gauge-ticks"><span>3h</span><span>2h</span><span>1h</span><span>0h</span></div>
      </div>

      <div className="status-row">
        <div className="status-clock">
          <div className="gauge gauge-mini" aria-hidden="true">
            <div className="gauge-tube">
              <div className="gauge-fill"><Shimmer /></div>
            </div>
          </div>
          <span className="status-dot" aria-hidden="true" />
          <span className="status-prefix">{t(lang, 'firstHour')}:</span>
          <span className="countdown-value" role="timer" aria-live="off">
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
        <div className="status-controls">
          <button
            type="button"
            className="status-button"
            onClick={toggleSound}
            aria-label={t(lang, 'soundLabel')}
            aria-pressed={Boolean(sound)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none">
              <path d="M4 9v6h4l5 4V5L8 9H4Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
              {sound
                ? <path d="M16 9a4 4 0 0 1 0 6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                : <path d="m17 9 4 6m0-6-4 6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />}
            </svg>
            <span className="status-button-label">{t(lang, sound ? 'soundOn' : 'soundOff')}</span>
          </button>
          <button
            type="button"
            className={`status-button reset-button${confirmReset ? ' confirming' : ''}`}
            onClick={handleReset}
          >
            {confirmReset ? t(lang, 'resetConfirm') : t(lang, 'resetCase')}
          </button>
        </div>
      </div>
      <p id="countdown-sr" className="sr-only" aria-live="polite" aria-atomic="true" />
    </section>
  );
}
