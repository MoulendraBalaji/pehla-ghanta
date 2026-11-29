import React from 'react';
import { enabledLanguages } from './features.js';
import { t } from './shared/strings.js';

const NAMES = { en: 'EN', hi: 'हिं', te: 'తె', ta: 'தமி' };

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
          {t(lang, 'quietMode')}
        </button>
      </div>
    </header>
  );
}
