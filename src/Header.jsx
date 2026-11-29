import React from 'react';
import { enabledLanguages } from './features.js';
import { t } from './shared/strings.js';

const NAMES = { en: 'EN', hi: 'हिं', te: 'తె', ta: 'தமி' };

function SpeakerIcon({ quiet }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none">
      <path d="M4 9v6h4l5 4V5L8 9H4Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      {quiet
        ? <path d="m17 9 4 6m0-6-4 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        : <path d="M16 9a4 4 0 0 1 0 6m2.5-8.5a7.5 7.5 0 0 1 0 11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />}
    </svg>
  );
}

export default function Header({ lang, setLang, scale, cycleScale, quiet, toggleQuiet }) {
  return (
    <header className="topbar">
      <p className="wordmark">{t(lang, 'appTitle')} · Pehla Ghanta</p>
      <div className="header-controls">
        <div className="segmented" role="group" aria-label={t(lang, 'langLabel')}>
          {enabledLanguages.map((code) => (
            <button
              key={code}
              type="button"
              className={code === lang ? 'segment active' : 'segment'}
              aria-pressed={code === lang}
              onClick={() => setLang(code)}
            >
              {NAMES[code] || code}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="icon-button"
          onClick={cycleScale}
          aria-label={`${t(lang, 'largeText')} ${scale}%`}
        >
          A+
        </button>
        <button
          type="button"
          className="icon-button"
          onClick={toggleQuiet}
          aria-label={t(lang, quiet ? 'quietOn' : 'quietOff')}
          aria-pressed={quiet}
        >
          <SpeakerIcon quiet={quiet} />
        </button>
      </div>
    </header>
  );
}
