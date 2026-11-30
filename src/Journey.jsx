import React from 'react';
import { t } from './shared/strings.js';

const PORTAL_DONE = 'journey-portal';
const POLICE_DONE = 'journey-police';

export default function Journey({
  lang = 'en',
  fields,
  texts,
  ack = '',
  savedAck = '',
  onAck,
  doneIds = [],
  onToggleDone,
}) {
  const digits = ack.replace(/\D/g, '');
  const wrongLength = digits.length > 0 && digits.length !== 14;
  const differs = savedAck && ack && ack.trim() !== savedAck.trim();
  const portalDone = doneIds.includes(PORTAL_DONE);
  const policeDone = doneIds.includes(POLICE_DONE);

  return (
    <section className="card journey" aria-labelledby="journey-title">
      <h2 id="journey-title">{t(lang, 'journeyTitle')}</h2>
      <ol className="journey-list">
        <li className="journey-step">
          <div className="journey-body">
            <p>{t(lang, 'journeyCall')}</p>
            <p className="call-hint">{t(lang, 'journeyCallHint')}</p>
          </div>
        </li>
        <li className="journey-step">
          <div className="journey-body">
            <p>{t(lang, 'journeyBank')}</p>
            <p className="call-hint">{t(lang, 'journeyBankPointer')}</p>
          </div>
        </li>
        <li className="journey-step">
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
                className="chip done-toggle"
                aria-pressed={portalDone}
                aria-label={`${t(lang, 'journeyMarkDone')} ${t(lang, 'journeyPortal')}`}
                onClick={() => onToggleDone?.(PORTAL_DONE)}
              >
                <span className="done-box" aria-hidden="true" />
                {t(lang, 'journeyMarkDone')}
              </button>
            </div>
            <p className="call-hint">{t(lang, 'journeyReportPointer')}</p>
          </div>
        </li>
        <li className="journey-step">
          <div className="journey-body">
            <p>{t(lang, 'journeyPolice')}</p>
            <div className="actions">
              <button
                type="button"
                className="chip done-toggle"
                aria-pressed={policeDone}
                aria-label={`${t(lang, 'journeyMarkDone')} ${t(lang, 'journeyPolice')}`}
                onClick={() => onToggleDone?.(POLICE_DONE)}
              >
                <span className="done-box" aria-hidden="true" />
                {t(lang, 'journeyMarkDone')}
              </button>
            </div>
            <p className="fineprint">{t(lang, 'journeyPoliceNote')}</p>
          </div>
        </li>
      </ol>
      {portalDone && policeDone && <p className="notice">{t(lang, 'journeyDone')}</p>}
      <p>
        {t(lang, 'refundPortal')}:{' '}
        <a className="secondary inline-link" href="https://cybercrime.gov.in/" target="_blank" rel="noopener noreferrer">
          cybercrime.gov.in
        </a>
      </p>
    </section>
  );
}
