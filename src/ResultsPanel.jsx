import React, { useEffect, useRef, useState } from 'react';
import { composeAll } from './shared/compose.js';
import { t } from './shared/strings.js';
import { copyText, speakText } from './speech.js';
import { gentleBuzz, playConfirmationSound } from './feedback.js';

function CopyButton({ text, label, lang, silent, sound, className = '' }) {
  const [status, setStatus] = useState('idle');
  const timer = useRef(null);

  useEffect(() => () => {
    try {
      window.clearTimeout(timer.current);
    } catch {
      // Nothing to clear.
    }
  }, []);

  const handleCopy = async () => {
    let ok = false;
    try {
      ok = await copyText(text);
    } catch {
      ok = false;
    }
    setStatus(ok ? 'copied' : 'failed');
    if (ok) {
      if (!silent) gentleBuzz();
      playConfirmationSound(sound && ok, silent);
    }
    try {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setStatus('idle'), 3000);
    } catch {
      setStatus('idle');
    }
  };

  return (
    <button
      type="button"
      className={`action-button copy-button${status === 'copied' ? ' copied' : ''} ${className}`}
      onClick={handleCopy}
    >
      {status === 'copied' ? `✓ ${t(lang, 'copied')}` : status === 'failed' ? t(lang, 'copyFailed') : label}
    </button>
  );
}

export default function ResultsPanel({ fields, lang = 'en', payments = [], silent = false, sound = false, stamp = false, share = false }) {
  const texts = composeAll(fields, lang, payments);
  const [reading, setReading] = useState(false);
  const [noVoice, setNoVoice] = useState(false);
  const stopRead = useRef(() => {});

  useEffect(() => () => stopRead.current(), []);

  const shareHref = `https://wa.me/?text=${encodeURIComponent(texts.call1930)}`;
  const cardClass = stamp ? 'result-card stamped' : 'result-card';
  const portalText = t(lang, 'openPortalLink');
  // deslop-ignore-next-line 15 — the arrow is a genuine external-link suffix.
  const portalArrow = portalText.match(/(\s*[↗→])\s*$/);
  const portalLabel = portalArrow ? portalText.slice(0, portalArrow.index) : portalText;
  const portalSuffix = portalArrow ? portalArrow[1].trim() : '';

  const printReceipts = () => {
    try {
      window.print?.();
    } catch {
      // Printing is optional; receipts stay on the page.
    }
  };

  const handleRead = () => {
    if (reading) {
      stopRead.current();
      stopRead.current = () => {};
      setReading(false);
      return;
    }
    setNoVoice(false);
    stopRead.current = speakText(texts.call1930, lang, () => setNoVoice(true), () => setReading(false));
    setReading(true);
  };

  return (
    <section className="results" aria-labelledby="results-title">
      <h2 id="results-title" className="sr-only">{t(lang, 'results')}</h2>
      <p className="ready-banner" role="status">{t(lang, 'readyBanner')}</p>

      <div className="results-grid">
        <article className={cardClass} data-accent="call">
          <h3>{t(lang, 'step1Title')}</h3>
          <pre className="result-text">{texts.call1930}</pre>
          <div className="card-actions">
            {!silent && (
              <button type="button" className="action-button btn-teal" onClick={handleRead}>
                {t(lang, reading ? 'stopReading' : 'readScript')}
              </button>
            )}
            <a className={`action-button btn-crimson${silent ? ' full-width' : ''}`} href="tel:1930">{t(lang, 'call1930')}</a>
            <CopyButton
              text={texts.call1930}
              label={t(lang, 'copy')}
              lang={lang}
              silent={silent}
              sound={sound}
              className="secondary full-width"
            />
          </div>
          {noVoice && <p className="notice">{t(lang, 'noVoice')}</p>}
        </article>

        <article className={cardClass} data-accent="bank">
          <h3>{t(lang, 'step2Title')}</h3>
          <pre className="result-text">{texts.bankFreeze}</pre>
          <CopyButton
            text={texts.bankFreeze}
            label={t(lang, 'copyBank')}
            copiedLabel={t(lang, 'copied')}
            lang={lang}
            silent={silent}
            sound={sound}
            className="btn-navy full-width"
          />
        </article>

        <article className={cardClass} data-accent="portal">
          <h3>{t(lang, 'step3Title')}</h3>
          <pre className="result-text">{texts.portalComplaint}</pre>
          <CopyButton
            text={texts.portalComplaint}
            label={t(lang, 'copyComplaint')}
            copiedLabel={t(lang, 'copied')}
            lang={lang}
            silent={silent}
            sound={sound}
            className="btn-teal full-width"
          />
          <a
            className="portal-link"
            href="https://cybercrime.gov.in/"
            target="_blank"
            rel="noopener noreferrer"
          >
            {portalLabel}{portalSuffix && <span className="cta-arrow" aria-hidden="true"> {portalSuffix}</span>}
          </a>
        </article>
      </div>

      <p className="warning-card">{t(lang, 'recoveryWarning')}</p>

      <div className="results-tools">
        <button type="button" className="secondary" onClick={printReceipts}>
          {t(lang, 'printReceipt')}
        </button>
        {share && (
          <>
            <a className="secondary inline-link" href={shareHref} target="_blank" rel="noopener noreferrer">
              {t(lang, 'shareText')}
            </a>
            <p className="share-note">{t(lang, 'shareOnlyScript')}</p>
          </>
        )}
      </div>
      {silent && <p className="notice">{t(lang, 'whisperNote')}</p>}
    </section>
  );
}
