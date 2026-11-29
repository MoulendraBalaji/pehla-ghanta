import React, { useEffect, useRef, useState } from 'react';
import { composeAll } from './shared/compose.js';
import { t } from './shared/strings.js';
import { copyText, speakText } from './speech.js';

function Card({ title, text, lang, silent, stamp }) {
  const [copied, setCopied] = useState('');
  const [reading, setReading] = useState(false);
  const [noVoice, setNoVoice] = useState(false);
  const stopRef = useRef(() => {});

  useEffect(() => () => stopRef.current(), []);

  const handleCopy = async () => {
    const ok = await copyText(text);
    setCopied(ok ? 'copied' : 'copyFailed');
    window.setTimeout(() => setCopied(''), 2200);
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
        <button type="button" className="secondary" onClick={handleCopy}>
          {t(lang, copied ? copied : 'copy')}
        </button>
        {!silent && (
          <button type="button" className="secondary" onClick={handleRead}>
            {t(lang, reading ? 'stopReading' : 'readAloud')}
          </button>
        )}
      </div>
      {noVoice && <p className="notice">{t(lang, 'noVoice')}</p>}
    </article>
  );
}

export default function ResultsPanel({ fields, lang = 'en', payments = [], silent = false, stamp = false, share = false }) {
  const texts = composeAll(fields, lang, payments);
  const shareHref = `https://wa.me/?text=${encodeURIComponent(texts.call1930)}`;
  return (
    <section className="results" aria-labelledby="results-title">
      <h2 id="results-title">{t(lang, 'results')}</h2>
      {silent && <p className="notice">{t(lang, 'whisperNote')}</p>}
      {share && (
        <>
          <a className="secondary inline-link" href={shareHref} target="_blank" rel="noopener noreferrer">
            {t(lang, 'shareText')}
          </a>
          <p className="share-note">{t(lang, 'sharePointer')}</p>
        </>
      )}
      <Card title={t(lang, 'callTitle')} text={texts.call1930} lang={lang} silent={silent} stamp={stamp} />
      <Card title={t(lang, 'bankTitle')} text={texts.bankFreeze} lang={lang} silent={silent} stamp={stamp} />
      <Card title={t(lang, 'portalTitle')} text={texts.portalComplaint} lang={lang} silent={silent} stamp={stamp} />
    </section>
  );
}
