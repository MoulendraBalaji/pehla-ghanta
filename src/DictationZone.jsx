import React, { useEffect, useRef, useState } from 'react';
import { t } from './shared/strings.js';

export default function DictationZone({
  lang = 'en',
  value = '',
  onChange,
  onSubmit,
  onSkip,
  inputRef,
  chips = [],
  disabled = false,
}) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const opener = useRef(null);
  const sheet = useRef(null);

  useEffect(() => {
    if (!sheetOpen) return undefined;
    const node = sheet.current;
    const focusables = () => [...(node?.querySelectorAll('button, [href], input, textarea') || [])];
    focusables()[0]?.focus();
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setSheetOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusables();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      opener.current?.focus();
    };
  }, [sheetOpen]);

  useEffect(() => {
    if (!inputRef?.current) return;
    try {
      if (window.matchMedia('(pointer: fine)').matches) inputRef.current.focus();
    } catch {
      // Desktop autofocus is an enhancement only.
    }
  }, [inputRef]);

  return (
    <div className="dictation-zone">
      <div className="dictation-top">
        <span className="pill">{t(lang, 'dictationReady')}</span>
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
      <div className="wave-bars" aria-hidden="true"><span /><span /><span /></div>
      <textarea
        ref={inputRef}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t(lang, 'textPlaceholder')}
        aria-label={t(lang, 'storyPrompt')}
        rows={5}
      />
      {chips.length > 0 && (
        <div className="quick-chips">
          {chips.map((chip) => (
            <button key={chip.id} type="button" className="chip" onClick={() => chip.onSelect(chip.value)}>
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
      {sheetOpen && (
        <div className="sheet-backdrop" onClick={() => setSheetOpen(false)}>
          <div className="sheet" ref={sheet} role="dialog" aria-modal="true" aria-label={t(lang, 'dictationHelp')} onClick={(event) => event.stopPropagation()}>
            <h2>{t(lang, 'dictationHelp')}</h2>
            <ol className="stack">
              <li>{t(lang, 'dictateStep1')}</li>
              <li>{t(lang, 'dictateStep2')}</li>
              <li>{t(lang, 'dictateStep3')}</li>
            </ol>
            <button type="button" className="primary" onClick={() => setSheetOpen(false)}>
              {t(lang, 'sendAnswer')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
