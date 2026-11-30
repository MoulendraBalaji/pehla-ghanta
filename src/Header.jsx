// deslop-ignore-file 24 — the shield-clock mark is hand-drawn and specific to this service.
import React from 'react';
import { enabledLanguages } from './features.js';
import { t } from './shared/strings.js';

const NAMES = { en: 'EN', hi: 'हिं', te: 'తె', ta: 'தமிழ்' };

export default function Header({ lang, setLang, scale, cycleScale, quiet, toggleQuiet }) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="brand">
          <svg className="brand-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M12 2 4 5v6c0 5 3.2 9.2 8 11 4.8-1.8 8-6 8-11V5l-8-3Z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
            <circle cx="12" cy="11" r="4" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M12 8.5V11l1.8 1.3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <span className="wordmark">{t(lang, 'appTitle')}</span>
        </div>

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
            className="utility-pill scale-pill"
            onClick={cycleScale}
            aria-label={`${t(lang, 'largeText')} ${scale}%`}
          >
            A+
          </button>
          <button
            type="button"
            className={`utility-pill quiet-pill${quiet ? ' active' : ''}`}
            onClick={toggleQuiet}
            aria-label={t(lang, quiet ? 'quietOn' : 'quietOff')}
            aria-pressed={quiet}
          >
            {t(lang, 'quietMode')}
          </button>
        </div>
      </div>
    </header>
  );
}
