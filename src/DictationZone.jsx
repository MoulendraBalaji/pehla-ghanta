// deslop-ignore-file 24 — concentric circles are the listening soundwave.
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
  placeholder,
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
  const understood = segments.filter((segment) => segment.kind);
  const sendText = t(lang, 'sendAnswer');
  // deslop-ignore-next-line 15 — the arrow is a genuine action suffix.
  const arrow = sendText.match(/(\s*[→↗])\s*$/);
  const sendLabel = arrow ? sendText.slice(0, arrow.index) : sendText;
  const sendArrow = arrow ? arrow[1].trim() : '';

  return (
    <div className="dictation-zone">
      <div className="dictation-top">
        <span className="ready-status">
          <span className="ready-dot" aria-hidden="true" />
          {t(lang, 'dictationReady')}
        </span>
        <button
          ref={opener}
          type="button"
          className="tips-button help-button"
          aria-label={t(lang, 'dictationHelp')}
          aria-expanded={sheetOpen}
          onClick={() => setSheetOpen(true)}
        >
          {t(lang, 'tipsButton')} <span aria-hidden="true">?</span>
        </button>
      </div>

      <div className={`input-wrap${burstPulse ? ' burst' : ''}`}>
        <textarea
          ref={inputRef}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          aria-label={t(lang, 'storyPrompt')}
          rows={5}
          spellCheck="false"
          disabled={disabled}
        />
      </div>

      {chips.length > 0 && (
        <div className="quick-chips" role="group" aria-label={t(lang, 'quickAnswers')}>
          {chips.map((chip) => (
            <button key={chip.id} type="button" className="chip" onClick={() => onSelect(chip)}>
              {chip.label}
            </button>
          ))}
        </div>
      )}

      <div className="highlight-layer" aria-hidden="true">
        <span className="highlight-caption">{t(lang, 'highlightLegend')}:</span>
        {understood.map((segment, index) => (
          <span
            key={index}
            className={`understood-token token-${segment.kind}`}
            style={{ animationDelay: `${index * 20}ms` }}
          >
            {segment.text}
          </span>
        ))}
      </div>

      <div className="input-meta">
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
        <span className="input-meta-hint">{t(lang, 'autoSendNote')}</span>
      </div>

      <div className="answer-actions">
        <button type="button" className="primary" onClick={onSubmit} disabled={disabled || !value.trim()}>
          {sendLabel}{sendArrow && <span className="cta-arrow" aria-hidden="true"> {sendArrow}</span>}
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
