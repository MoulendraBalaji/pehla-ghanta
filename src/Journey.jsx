import React, { useState } from 'react';
import { t } from './shared/strings.js';

export default function Journey({ lang = 'en', texts, ack = '', savedAck = '', onAck }) {
  const [portalDone, setPortalDone] = useState(false);
  const [policeAsked, setPoliceAsked] = useState(false);
  const digits = ack.replace(/\D/g, '');
  const wrongLength = digits.length > 0 && digits.length !== 14;
  const differs = savedAck && ack && ack.trim() !== savedAck.trim();

  return (
    <section className="card journey" aria-labelledby="journey-title">
      <h2 id="journey-title">{t(lang, 'journeyTitle')}</h2>
      <ol className="journey-list">
        <li className="journey-step">
          <span className="journey-num" aria-hidden="true">1</span>
          <div className="journey-body">
            <p>{t(lang, 'journeyCall')}</p>
            <a className="secondary inline-link" href="tel:1930" aria-label={t(lang, 'call1930Bar')}>1930</a>
          </div>
        </li>
        <li className="journey-step">
          <span className="journey-num" aria-hidden="true">2</span>
          <div className="journey-body">
            <p>{t(lang, 'journeyBank')}</p>
            <pre className="journey-pre">{texts.bankFreeze}</pre>
          </div>
        </li>
        <li className="journey-step">
          <span className="journey-num" aria-hidden="true">3</span>
          <div className="journey-body">
            <p>{t(lang, 'journeyAck')}</p>
            <input
              value={ack}
              onChange={(event) => onAck?.(event.target.value)}
              inputMode="numeric"
              placeholder="00000000000000"
              aria-label={t(lang, 'ackLabel')}
            />
            <p className="fineprint">{t(lang, 'journeyAckHelp')}</p>
            {(wrongLength || differs) && (
              <p className="warning">{t(lang, differs ? 'journeyAckDifferent' : 'ackLengthWarning')}</p>
            )}
            {ack && !wrongLength && !differs && <p className="notice">{t(lang, 'ackSaved')}</p>}
          </div>
        </li>
        <li className="journey-step">
          <span className="journey-num" aria-hidden="true">4</span>
          <div className="journey-body">
            <p>{t(lang, 'journeyPortal')}</p>
            <div className="actions">
              <a
                className="secondary inline-link"
                href="https://cybercrime.gov.in/"
                target="_blank"
                rel="noopener noreferrer"
              >
                {t(lang, 'openPortal')}
              </a>
              <button
                type="button"
                className="chip"
                aria-pressed={portalDone}
                onClick={() => setPortalDone((current) => !current)}
              >
                {portalDone ? t(lang, 'portalFiled') : t(lang, 'markPortalDone')}
              </button>
            </div>
            {(differs || portalDone) && <pre className="journey-pre">{texts.portalComplaint}</pre>}
          </div>
        </li>
        <li className="journey-step">
          <span className="journey-num" aria-hidden="true">5</span>
          <div className="journey-body">
            <p>{t(lang, 'journeyPolice')}</p>
            <div className="actions">
              <button
                type="button"
                className="chip"
                aria-pressed={policeAsked}
                onClick={() => setPoliceAsked((current) => !current)}
              >
                {policeAsked ? t(lang, 'policeAskedDone') : t(lang, 'markPoliceDone')}
              </button>
            </div>
            <p className="fineprint">{t(lang, 'journeyPoliceNote')}</p>
          </div>
        </li>
      </ol>
      {portalDone && policeAsked && <p className="notice">{t(lang, 'journeyDone')}</p>}
      <p className="journey-status">
        {t(lang, 'refundPortal')}:{' '}
        <a className="secondary inline-link" href="https://cybercrime.gov.in/" target="_blank" rel="noopener noreferrer">
          cybercrime.gov.in
        </a>
      </p>
    </section>
  );
}
