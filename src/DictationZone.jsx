import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { t } from './shared/strings.js';
import { highlightSegments } from './highlight.js';
import { isDictationBurst } from './burst.js';

const HelpSheet = lazy(() => import('./HelpSheet.jsx'));

export default function DictationZone({
  lang = 'en',
  value = '',
  fields = {},
  onChange,
  onSelect,
  onSubmit,
  onSkip,
  inputRef,
  chips = [],
  disabled = false,
  autoSend = true,
  onToggleAutoSend,
  autoPending = false,
  onCancel,
}) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [burstPulse, setBurstPulse] = useState(false);
  const opener = useRef(null);
  const layer = useRef(null);
  const previous = useRef(value);
  const burstTimer = useRef(null);

  useEffect(() => {
    const before = previous.current;
    previous.current = value;
    if (!isDictationBurst(before, value)) return;
    setBurstPulse(true);
    try {
      window.clearTimeout(burstTimer.current);
      burstTimer.current = window.setTimeout(() => setBurstPulse(false), 600);
    } catch {
      setBurstPulse(false);
    }
  }, [value]);

  useEffect(() => () => {
    try {
      window.clearTimeout(burstTimer.current);
    } catch {
      // Nothing to clean up.
    }
  }, []);

  useEffect(() => {
    if (!inputRef?.current) return;
    try {
      if (window.matchMedia('(pointer: fine)').matches) inputRef.current.focus();
    } catch {
      // Desktop autofocus is an enhancement only.
    }
  }, [inputRef]);

  const segments = highlightSegments(value, fields);

  return (
    <div className="dictation-zone">
      <div className="dictation-top">
        <span className="pill">{t(lang, 'dictationReady')}</span>
        <span className="highlight-key">{t(lang, 'highlightLegend')}</span>
        <button
          ref={opener}
          type="button"
          className="icon-button help-button"
          aria-label={t(lang, 'dictationHelp')}
          aria-expanded={sheetOpen}
          onClick={() => setSheetOpen(true)}
        >
          ?
        </button>
      </div>
      <div className={`input-wrap${burstPulse ? ' burst' : ''}`}>
        <div className="highlight-layer" ref={layer} aria-hidden="true">
          {segments.map((segment, index) => segment.kind
            ? <span key={index} className={`hl-token hl-${segment.kind}`}>{segment.text}</span>
            : <span key={index}>{segment.text}</span>)}
        </div>
        <textarea
          ref={inputRef}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onScroll={(event) => {
            if (layer.current) layer.current.scrollTop = event.currentTarget.scrollTop;
          }}
          placeholder={t(lang, 'textPlaceholder')}
          aria-label={t(lang, 'storyPrompt')}
          rows={5}
          spellCheck="false"
          disabled={disabled}
        />
      </div>
      <button
        type="button"
        className={`toggle${autoSend ? ' on' : ''}`}
        aria-label={t(lang, 'autoSend')}
        aria-pressed={autoSend}
        onClick={onToggleAutoSend}
        disabled={disabled}
      >
        <span className="toggle-dot" aria-hidden="true" />
        {t(lang, autoSend ? 'autoSendOn' : 'autoSendOff')}
      </button>
      <p className="fineprint">{t(lang, 'autoSendNote')}</p>
      {chips.length > 0 && (
        <div className="quick-chips" role="group" aria-label={t(lang, 'quickAnswers')}>
          {chips.map((chip) => (
            <button key={chip.id} type="button" className="chip" onClick={() => onSelect(chip)}>
              {chip.label}
            </button>
          ))}
        </div>
      )}
      <div className="answer-actions">
        <button type="button" className="primary" onClick={onSubmit} disabled={disabled || !value.trim()}>
          {t(lang, 'sendAnswer')}
        </button>
        <button type="button" className="secondary" onClick={onSkip}>
          {t(lang, 'dontKnow')}
        </button>
      </div>
      {autoPending && (
        <div className="send-progress" role="status">
          <span className="send-rule" aria-hidden="true"><span className="send-fill" /></span>
          <span>{t(lang, 'sending')}</span>
          <button type="button" className="link" onClick={onCancel}>{t(lang, 'cancelSend')}</button>
        </div>
      )}
      {sheetOpen && (
        <Suspense fallback={null}>
          <HelpSheet
            lang={lang}
            onClose={() => setSheetOpen(false)}
            returnFocus={opener.current}
          />
        </Suspense>
      )}
    </div>
  );
}
