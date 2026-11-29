import React, { useEffect, useRef, useState } from 'react';
import { composeAll } from './shared/compose.js';
import { t } from './shared/strings.js';
import { copyText, speakText } from './speech.js';
import { gentleBuzz, playConfirmationSound } from './feedback.js';

function Receipt({ title, text, lang, silent, sound = false, stamp }) {
  const [copied, setCopied] = useState('');
  const [toast, setToast] = useState('');
  const [reading, setReading] = useState(false);
  const [noVoice, setNoVoice] = useState(false);
  const stopRef = useRef(() => {});
  const toastTimer = useRef(null);

  useEffect(() => () => {
    try {
      window.clearTimeout(toastTimer.current);
    } catch {
      // Nothing to clean up.
    }
    stopRef.current();
  }, []);

  const handleCopy = async () => {
    let ok = false;
    try {
      ok = await copyText(text);
    } catch {
      ok = false;
    }
    setCopied(ok ? 'copied' : 'copyFailed');
    setToast(t(lang, ok ? 'copiedToast' : 'copyFailed'));
    if (ok && !silent) gentleBuzz();
    playConfirmationSound(sound && ok, silent);
    try {
      window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => {
        setToast('');
        setCopied('');
      }, 2200);
    } catch {
      setToast('');
      setCopied('');
    }
  };

  const handleRead = () => {
    if (reading) {
      stopRef.current();
      stopRef.current = () => {};
      setReading(false);
      return;
    }
    setNoVoice(false);
    stopRef.current = speakText(text, lang, () => setNoVoice(true), () => setReading(false));
    setReading(true);
  };

  return (
    <article className={`result-card${stamp ? ' stamped' : ''}`}>
      <h3>{title}</h3>
      <pre className="result-text">{text}</pre>
      <div className="card-actions">
        <button
          type="button"
          className={`secondary copy-button${copied === 'copied' ? ' copied' : ''}`}
          onClick={handleCopy}
        >
          <svg className="copy-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none">
            <g className="icon-copy" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
              <rect x="8" y="8" width="11" height="12" rx="2" />
              <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h2" />
            </g>
            <path className="icon-check" d="m5 12 4 4 10-10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>{t(lang, copied || 'copy')}</span>
        </button>
        {!silent && (
          <button type="button" className="secondary" onClick={handleRead}>
            {t(lang, reading ? 'stopReading' : 'readAloud')}
          </button>
        )}
      </div>
      {noVoice && <p className="notice">{t(lang, 'noVoice')}</p>}
      {toast && <p className="toast" role="status">{toast}</p>}
    </article>
  );
}

export default function ResultsPanel({ fields, lang = 'en', payments = [], silent = false, sound = false, stamp = false, share = false }) {
  const texts = composeAll(fields, lang, payments);
  const shareHref = `https://wa.me/?text=${encodeURIComponent(texts.call1930)}`;
  const printReceipts = () => {
    try {
      window.print?.();
    } catch {
      // Printing is optional; receipts stay on the page.
    }
  };
  return (
    <section className="results" aria-labelledby="results-title">
      <h2 id="results-title">{t(lang, 'results')}</h2>
      <button type="button" className="secondary print-button" onClick={printReceipts}>
        {t(lang, 'printReceipt')}
      </button>
      {silent && <p className="notice">{t(lang, 'whisperNote')}</p>}
      {share && (
        <>
          <a className="secondary inline-link" href={shareHref} target="_blank" rel="noopener noreferrer">
            {t(lang, 'shareText')}
          </a>
          <p className="share-note">{t(lang, 'shareOnlyScript')}</p>
        </>
      )}
      <Receipt title={t(lang, 'callTitle')} text={texts.call1930} lang={lang} silent={silent} sound={sound} stamp={stamp} />
      <Receipt title={t(lang, 'bankTitle')} text={texts.bankFreeze} lang={lang} silent={silent} sound={sound} stamp={stamp} />
      <Receipt title={t(lang, 'portalTitle')} text={texts.portalComplaint} lang={lang} silent={silent} sound={sound} stamp={stamp} />
    </section>
  );
}
