import React, { useEffect, useRef } from 'react';
import { t } from './shared/strings.js';

export default function HelpSheet({ lang = 'en', onClose, returnFocus }) {
  const sheet = useRef(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const focusables = () => [...(sheet.current?.querySelectorAll('button, [href], input, textarea') || [])];
    focusables()[0]?.focus();
    const onKey = (event) => {
      if (event.key === 'Escape') {
        onCloseRef.current?.();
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
      try {
        document.removeEventListener('keydown', onKey);
        returnFocus?.focus?.();
      } catch {
        // Focus restoration is best-effort.
      }
    };
  }, [returnFocus]);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className="sheet"
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-label={t(lang, 'dictationHelp')}
        onClick={(event) => event.stopPropagation()}
      >
        <h2>{t(lang, 'dictationHelp')}</h2>
        <ol className="stack">
          <li>{t(lang, 'dictateStep1')}</li>
          <li>{t(lang, 'dictateStep2')}</li>
          <li>{t(lang, 'dictateStep3')}</li>
        </ol>
        <button type="button" className="primary" onClick={() => onCloseRef.current?.()}>
          {t(lang, 'gotIt')}
        </button>
      </div>
    </div>
  );
}
