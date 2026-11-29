import React, { lazy, Suspense, useCallback, useEffect, useReducer, useRef, useState } from 'react';
import features, { enabledLanguages } from './features.js';
import { createInitialState, dialogueReducer, isYesPhrase, QUESTION_KEYS } from './shared/dialogue.js';
import { extractFacts } from './shared/engine.js';
import { composeAll, composeSummary } from './shared/compose.js';
import { FIELD_ORDER } from './shared/schema.js';
import { t } from './shared/strings.js';
import { loadCase, saveCase, clearCase } from './storage.js';
import {
  clearPrefs,
  loadQuiet,
  loadScale,
  loadSound,
  saveQuiet,
  saveScale,
  saveSound,
  SCALES,
} from './storagePrefs.js';
import { speakText } from './speech.js';
import { gentleBuzz, playConfirmationSound } from './feedback.js';
import { getAdvice } from './advice.js';
import { isDictationBurst } from './burst.js';
import { loadLanguageFont } from './fonts.js';
import { DEMOS } from './demo.js';
import Countdown from './Countdown.jsx';
import Header from './Header.jsx';
import Rail from './Rail.jsx';
import DictationZone from './DictationZone.jsx';
import ScreenBoundary from './ScreenBoundary.jsx';

const ResultsPanel = lazy(() => import('./ResultsPanel.jsx'));
const FillAlong = lazy(() => import('./FillAlong.jsx'));
const EvidenceChecklist = lazy(() => import('./EvidenceChecklist.jsx'));
const Journey = lazy(() => import('./Journey.jsx'));

const WARNING_KEYS = Object.freeze({
  sensitive_removed: 'warningRedacted',
  aadhaar_ignored: 'warningAadhaar',
});
const FIELD_LABEL_KEYS = Object.freeze({
  amount: 'fieldAmount',
  when: 'fieldWhen',
  bank: 'fieldBank',
  ref: 'fieldRef',
  scammer: 'fieldScammer',
});
const BANK_CHIPS = Object.freeze(['PhonePe', 'Google Pay', 'Paytm', 'SBI', 'HDFC', 'ICICI', 'Axis']);
const TIME_CHIPS = Object.freeze([
  { id: 'just', labelKey: 'chipJustNow', value: 'just now' },
  { id: '15', labelKey: 'chip15', value: '15 minutes ago' },
  { id: '30', labelKey: 'chip30', value: '30 minutes ago' },
  { id: '60', labelKey: 'chip1Hour', value: '1 hour ago' },
  { id: 'yesterday', labelKey: 'chipYesterday', value: 'yesterday' },
]);

function fieldValue(value, lang) {
  if (value === null || value === undefined || value === '') return t(lang, 'pending');
  if (typeof value === 'object') return value.label || value.at || t(lang, 'pending');
  return String(value);
}

export default function App() {
  const savedRef = useRef(null);
  const [state, dispatch] = useReducer(dialogueReducer, undefined, () => {
    const saved = loadCase();
    savedRef.current = saved;
    return createInitialState(Date.now(), saved);
  });
  const [lang, setLang] = useState(savedRef.current?.lang || 'en');
  const [input, setInput] = useState('');
  const [notice, setNotice] = useState('');
  const [demoBusy, setDemoBusy] = useState(false);
  const [demoText, setDemoText] = useState('');
  const [storageOk, setStorageOk] = useState(true);
  const [paymentAsked, setPaymentAsked] = useState(false);
  const [paymentDeclined, setPaymentDeclined] = useState(false);
  const [paymentInput, setPaymentInput] = useState('');
  const [ack, setAck] = useState(savedRef.current?.ack || '');
  const [scale, setScale] = useState(loadScale);
  const [quiet, setQuiet] = useState(() => {
    const saved = savedRef.current;
    if (saved && typeof saved.whisper === 'boolean') return saved.whisper; // legacy key
    if (typeof saved?.quiet === 'boolean') return saved.quiet;
    return Boolean(loadQuiet());
  });
  const [sound, setSound] = useState(loadSound);
  const [reading, setReading] = useState(false);
  const [autoSend, setAutoSend] = useState(true);
  const [autoPending, setAutoPending] = useState(false);

  const submitRef = useRef(() => {});
  const autoTimer = useRef(null);
  const pendingText = useRef('');
  const previousInput = useRef('');
  const inputRef = useRef(null);
  const headingRef = useRef(null);
  const summaryRef = useRef(null);
  const demoTimer = useRef(null);
  const phaseRef = useRef(state.phase);
  const currentRef = useRef(state.current);
  const stopRead = useRef(() => {});

  useEffect(() => {
    const ok = saveCase({ ...state, lang, quiet, ack });
    setStorageOk(ok);
  }, [state, lang, quiet, ack]);

  useEffect(() => {
    try {
      document.documentElement.lang = lang;
    } catch {
      // The app still works if the document element is unavailable.
    }
  }, [lang]);

  useEffect(() => {
    try {
      document.documentElement.dataset.scale = String(scale);
    } catch {
      // Text size falls back to the root default.
    }
  }, [scale]);

  useEffect(() => {
    if (lang === 'te') loadLanguageFont('te').catch(() => {});
    if (lang === 'ta') loadLanguageFont('ta').catch(() => {});
  }, [lang]);

  useEffect(() => {
    phaseRef.current = state.phase;
    currentRef.current = state.current;
  }, [state.phase, state.current]);

  useEffect(() => {
    let frame = null;
    try {
      frame = window.requestAnimationFrame(() => headingRef.current?.focus());
    } catch {
      headingRef.current?.focus();
    }
    return () => {
      try {
        if (frame !== null) window.cancelAnimationFrame(frame);
      } catch {
        // Nothing to cancel.
      }
    };
  }, [state.phase]);

  useEffect(() => () => {
    try {
      window.clearInterval(demoTimer.current);
    } catch {
      // Nothing to cancel.
    }
    cancelAutoSend();
    stopRead.current();
  }, []);

  const cycleScale = useCallback(() => {
    setScale((current) => {
      const index = SCALES.indexOf(String(current));
      const next = SCALES[(index + 1) % SCALES.length];
      saveScale(next);
      return next;
    });
  }, []);

  const toggleQuiet = useCallback(() => {
    const next = !quiet;
    setQuiet(next);
    saveQuiet(next);
    if (next) {
      stopRead.current();
      setReading(false);
    }
    setNotice(t(lang, next ? 'quietOn' : 'quietOff'));
  }, [quiet, lang]);

  const toggleSound = useCallback(() => {
    const next = !sound;
    setSound(next);
    saveSound(next);
    setNotice(t(lang, next && !quiet ? 'soundOn' : 'soundOff'));
  }, [sound, quiet, lang]);

  const cancelAutoSend = useCallback(() => {
    try {
      window.clearTimeout(autoTimer.current);
    } catch {
      // No timer is running.
    }
    autoTimer.current = null;
    pendingText.current = '';
    setAutoPending(false);
  }, []);

  const startAutoSend = useCallback((text) => {
    cancelAutoSend();
    const trimmed = String(text || '').trim();
    if (!autoSend || demoBusy || trimmed.length < 8) return;
    pendingText.current = trimmed;
    setAutoPending(true);
    try {
      autoTimer.current = window.setTimeout(() => {
        const answer = pendingText.current;
        cancelAutoSend();
        if (answer) submitRef.current(answer);
      }, 2500);
    } catch {
      cancelAutoSend();
    }
  }, [autoSend, demoBusy, cancelAutoSend]);

  const toggleAutoSend = useCallback(() => {
    setAutoSend((current) => {
      const next = !current;
      if (!next) cancelAutoSend();
      return next;
    });
  }, [cancelAutoSend]);

  const handleTextChange = useCallback((raw) => {
    const value = String(raw || '');
    const before = previousInput.current;
    previousInput.current = value;
    setDemoText('');
    setInput(value);
    if (state.phase !== 'ASK' || demoBusy) return;
    if (autoSend && isDictationBurst(before, value) && value.trim().length >= 8) {
      startAutoSend(value);
    } else if (value.length - before.length < 8) {
      // Any small edit, including a correction or deletion, cancels the ring.
      cancelAutoSend();
    }
  }, [state.phase, demoBusy, autoSend, startAutoSend, cancelAutoSend]);

  useEffect(() => {
    previousInput.current = '';
    cancelAutoSend();
  }, [state.phase, cancelAutoSend]);

  const handleSubmit = useCallback((raw, options = {}) => {
    const text = String(raw || '').trim();
    if (!text && !options.skip) return;
    cancelAutoSend();
    previousInput.current = '';
    setDemoText('');
    if (!quiet) {
      gentleBuzz();
      playConfirmationSound(sound, quiet);
    }
    stopRead.current();
    setReading(false);
    if (state.phase === 'CONFIRM' && isYesPhrase(text)) {
      dispatch({ type: 'RESULTS' });
      setInput('');
      return;
    }
    const at = new Date();
    let facts = null;
    let warnings = [];
    let redacted = false;
    let safeText = '';

    if (text && !options.skip) {
      const extraction = extractFacts(text, { now: at });
      facts = extraction.fields;
      warnings = extraction.warnings;
      redacted = extraction.redacted;
      safeText = extraction.safeText || text;
    }
    if (state.phase === 'GREET' && !options.skip) {
      dispatch({ type: 'GREET', startedAt: at.getTime() });
    }
    dispatch({
      type: 'STORY',
      text: safeText,
      facts,
      warnings,
      redacted,
      skip: Boolean(options.skip),
      now: at,
      field: options.field || (phaseRef.current === 'ASK' ? currentRef.current : undefined),
    });
    setInput('');
  }, [state.phase, cancelAutoSend, quiet, sound]);

  useEffect(() => {
    submitRef.current = handleSubmit;
  }, [handleSubmit]);

  const runDemo = (demo) => {
    if (demoBusy) return;
    cancelAutoSend();
    previousInput.current = '';
    try {
      window.clearInterval(demoTimer.current);
    } catch {
      // Nothing to cancel.
    }
    setLang(demo.lang);
    setDemoBusy(true);
    setDemoText('');
    let index = 0;
    demoTimer.current = window.setInterval(() => {
      index += 4;
      setDemoText(demo.text.slice(0, index));
      if (index >= demo.text.length) {
        try {
          window.clearInterval(demoTimer.current);
        } catch {
          // The demo already finished.
        }
        setDemoText('');
        setDemoBusy(false);
        submitRef.current(demo.text, { fromDemo: true });
      }
    }, 16);
  };

  const addPayment = () => {
    const text = paymentInput.trim();
    if (!text || state.payments.length >= 10) return;
    const amount = extractFacts(text, { now: new Date() }).fields.amount;
    if (amount) {
      dispatch({ type: 'ADD_PAYMENT', payment: { id: Date.now(), amount } });
      setPaymentInput('');
    }
  };

  const clearEverything = () => {
    cancelAutoSend();
    previousInput.current = '';
    stopRead.current();
    setReading(false);
    clearCase();
    clearPrefs();
    dispatch({ type: 'RESET' });
    setInput('');
    setNotice('');
    setPaymentAsked(false);
    setPaymentDeclined(false);
    setPaymentInput('');
    setAck('');
    setLang('en');
    setScale('100');
    setQuiet(false);
    setSound(false);
  };

  const totalPayments = state.payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
  const summary = composeSummary(state.fields, lang, state.payments);
  const headingText = state.phase === 'ASK' && state.current
    ? t(lang, QUESTION_KEYS[state.current])
    : state.phase === 'GREET'
      ? t(lang, 'headline')
      : state.phase === 'CONFIRM'
        ? t(lang, 'caseSlip')
        : t(lang, 'documentsTitle');

  const readAloud = () => {
    if (quiet || !features.quietMode) return;
    stopRead.current();
    if (reading) {
      setReading(false);
      return;
    }
    stopRead.current = speakText(headingText, lang, () => setNotice(t(lang, 'noVoice')), () => setReading(false));
    setReading(true);
  };

  const quickChips = state.current === 'bank'
    ? [
        ...BANK_CHIPS.map((name) => ({ id: name, label: name, value: name, submit: false })),
        { id: 'other', label: t(lang, 'chipOtherBank'), value: 'other bank', submit: false },
      ]
    : state.current === 'when'
      ? TIME_CHIPS.map((chip) => ({ id: chip.id, label: t(lang, chip.labelKey), value: chip.value, submit: true }))
      : state.current === 'ref' || state.current === 'scammer'
        ? [{ id: 'dontknow', label: t(lang, 'dontKnow'), value: '', submit: 'skip' }]
        : [];

  const onChip = (chip) => {
    if (chip.submit === 'skip') {
      handleSubmit('', { skip: true });
      return;
    }
    if (chip.submit) {
      handleSubmit(chip.value, { field: state.current });
      return;
    }
    handleTextChange(chip.value);
    try {
      window.requestAnimationFrame(() => inputRef.current?.focus());
    } catch {
      inputRef.current?.focus();
    }
  };

  const advice = getAdvice(state.fields.scamType, lang);
  const screenTestId = {
    GREET: 'screen-open',
    ASK: 'screen-tell',
    CONFIRM: 'screen-check',
    RESULTS: 'screen-documents',
  }[state.phase];

  const notices = (
    <>
      {notice && <p className="notice" role="status">{notice}</p>}
      {state.warnings.map((code) => (
        <p className="warning" role="status" key={code}>{t(lang, WARNING_KEYS[code] || code)}</p>
      ))}
    </>
  );

  return (
    <div className="shell">
      <Header
        lang={lang}
        setLang={setLang}
        scale={scale}
        cycleScale={cycleScale}
        quiet={quiet}
        toggleQuiet={toggleQuiet}
      />

      {state.phase !== 'GREET' && <Countdown startedAt={state.startedAt} lang={lang} />}
      {state.phase !== 'GREET' && <Rail fields={state.fields} current={state.current} lang={lang} />}
      {notices}

      <div className="screen-wrap" key={state.phase}>
        <ScreenBoundary
          message={t(lang, 'bugNote')}
          resetLabel={t(lang, 'startCase')}
          onReset={clearEverything}
        >
          <main className="screen" data-testid={screenTestId}>
            <div className="heading-row">
              <h1 ref={headingRef} tabIndex={-1} className={state.phase === 'ASK' ? 'question' : 'screen-title'}>
                {state.phase === 'ASK' && (
                  <span aria-live="polite" aria-atomic="true">{headingText}</span>
                )}
                {state.phase !== 'ASK' && headingText}
              </h1>
              {!quiet && features.quietMode && (
                <button type="button" className="icon-button speaker" onClick={readAloud} aria-label={t(lang, 'readQuestion')}>
                  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none">
                    <path d="M4 9v6h4l5 4V5L8 9H4Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                    <path d="M16 9a4 4 0 0 1 0 6m2.5-8.5a7.5 7.5 0 0 1 0 11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                </button>
              )}
            </div>

            {state.phase === 'GREET' && (
              <div className="stack">
                <p className="lead">{t(lang, 'productFrame')}</p>
                <p className="fineprint">{t(lang, 'frameNote')}</p>
                <button type="button" className="primary" onClick={() => {
                  dispatch({ type: 'GREET', startedAt: Date.now() });
                }}>
                  {t(lang, 'startCase')}
                </button>
                <div className="demo-row">
                  <span>{t(lang, 'demo')}</span>
                  {DEMOS.map((demo) => (
                    <button key={demo.id} type="button" className="chip" onClick={() => runDemo(demo)} disabled={demoBusy}>
                      {t(lang, demo.labelKey)}
                    </button>
                  ))}
                </div>
                <section className="how" aria-labelledby="how-title">
                  <h2 id="how-title">{t(lang, 'howItWorks')}</h2>
                  <ol className="how-list">
                    <li><span>1</span>{t(lang, 'stepSpeak')}</li>
                    <li><span>2</span>{t(lang, 'stepCheck')}</li>
                    <li><span>3</span>{t(lang, 'stepCopy')}</li>
                  </ol>
                </section>
              </div>
            )}

            {state.phase === 'ASK' && (
              <div className="stack">
                <DictationZone
                  lang={lang}
                  value={demoText || input}
                  fields={state.fields}
                  onChange={handleTextChange}
                  onSelect={onChip}
                  onSubmit={() => handleSubmit(demoText || input)}
                  onSkip={() => handleSubmit('', { skip: true })}
                  inputRef={inputRef}
                  chips={quickChips}
                  disabled={demoBusy}
                  autoSend={autoSend}
                  onToggleAutoSend={toggleAutoSend}
                  autoPending={autoPending}
                  onCancel={cancelAutoSend}
                />
                <p className="fineprint">{t(lang, 'scamTypeNote')}</p>
              </div>
            )}

            {state.phase === 'CONFIRM' && (
              <div className="stack">
                <section className="card slip" aria-label={t(lang, 'caseSlip')}>
                  <p className="summary" ref={summaryRef}>{summary}</p>
                  <ul className="slip-rows">
                    {FIELD_ORDER.map((field) => (
                      <li key={field}>
                        <button type="button" className="slip-row" onClick={() => dispatch({ type: 'ASK', field })}>
                          <span className="slip-label">{t(lang, FIELD_LABEL_KEYS[field])}</span>
                          <span className="slip-value">{fieldValue(state.fields[field], lang)}</span>
                          <span className="slip-edit">{t(lang, 'tapToEdit')}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>

                {features.multiPayment && (
                  <section className="card">
                    <p>{t(lang, 'morePayments')}</p>
                    {!paymentAsked && !paymentDeclined && (
                      <div className="actions">
                        <button type="button" className="secondary" onClick={() => { setPaymentAsked(true); setPaymentDeclined(false); }}>
                          {t(lang, 'yes')}
                        </button>
                        <button type="button" className="secondary" onClick={() => { setPaymentAsked(false); setPaymentDeclined(true); }}>
                          {t(lang, 'no')}
                        </button>
                      </div>
                    )}
                    {!paymentAsked && paymentDeclined && (
                      <p className="payment-declined">
                        {t(lang, 'noMorePayments')}{' '}
                        <button type="button" className="link" onClick={() => setPaymentDeclined(false)}>{t(lang, 'change')}</button>
                      </p>
                    )}
                    {paymentAsked && state.payments.length < 10 ? (
                      <div className="actions">
                        <input
                          value={paymentInput}
                          onChange={(event) => setPaymentInput(event.target.value)}
                          placeholder={t(lang, 'amountQuestion')}
                          aria-label={t(lang, 'amountQuestion')}
                          inputMode="numeric"
                          enterKeyHint="done"
                        />
                        <button type="button" className="secondary" onClick={addPayment}>{t(lang, 'addPayment')}</button>
                      </div>
                    ) : <p>{t(lang, 'maxPayments')}</p>}
                    {state.payments.length > 0 && (
                      <>
                        <ul className="payment-list">
                          {state.payments.map((payment) => <li key={payment.id}>₹{Number(payment.amount).toLocaleString('en-IN')}</li>)}
                        </ul>
                        <p>{t(lang, 'paymentTotal')}: ₹{totalPayments.toLocaleString('en-IN')}</p>
                      </>
                    )}
                  </section>
                )}

                <section className="card reality" aria-label={t(lang, 'stopNow')}>
                  <h2>{t(lang, 'stopNow')}</h2>
                  <p>{advice.sentence}</p>
                  <p>{advice.firstAction}</p>
                </section>

                <button type="button" className="primary" onClick={() => dispatch({ type: 'RESULTS' })}>
                  {t(lang, 'makeDocuments')}
                </button>
              </div>
            )}

            {state.phase === 'RESULTS' && (
              <div className="stack">
                <p className="hint">{t(lang, 'cannotFreeze')}</p>
                <section className="card reality" aria-label={t(lang, 'stopNow')}>
                  <h2>{t(lang, 'stopNow')}</h2>
                  <p>{advice.sentence}</p>
                </section>
                <Suspense fallback={<p className="notice">{t(lang, 'results')}…</p>}>
                  <ResultsPanel
                    fields={state.fields}
                    lang={lang}
                    payments={state.payments}
                    silent={quiet}
                    sound={sound}
                    share={features.whatsapp}
                  />
                  <section className="timeline-section" aria-labelledby="timeline-title">
                    <h2 id="timeline-title">{t(lang, 'doThisNow')}</h2>
                    <FillAlong fields={state.fields} payments={state.payments} lang={lang} />
                    <EvidenceChecklist lang={lang} />
                    {features.journey && (
                      <Journey
                        lang={lang}
                        fields={state.fields}
                        texts={composeAll(state.fields, lang, state.payments)}
                        ack={ack}
                        savedAck={savedRef.current?.ack || ''}
                        onAck={setAck}
                      />
                    )}
                  </section>
                </Suspense>
              </div>
            )}
          </main>
        </ScreenBoundary>
      </div>

      <footer className="footer">
        <button type="button" className="link" onClick={clearEverything}>{t(lang, 'clearAll')}</button>
        <button
          type="button"
          className="link"
          aria-label={t(lang, 'soundLabel')}
          aria-pressed={sound && !quiet}
          onClick={toggleSound}
        >
          {t(lang, sound && !quiet ? 'soundOn' : 'soundOff')}
        </button>
        <p className="fineprint">{t(lang, storageOk ? 'savedNote' : 'savedFallback')}</p>
        <p className="fineprint">{t(lang, 'noRecovery')}</p>
        <p className="fineprint" hidden={state.phase === 'RESULTS'}>{t(lang, 'cannotFreeze')}</p>
        {features.llm && <p className="fineprint">{t(lang, 'llmNote')}</p>}
      </footer>

      <a className="call-bar" href="tel:1930" aria-label={t(lang, 'call1930Bar')}>
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
          <path
            d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.7 2 2 0 0 1 6.5 3.5Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span>{t(lang, 'call1930Bar')}</span>
      </a>
    </div>
  );
}
