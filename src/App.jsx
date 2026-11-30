// deslop-ignore-file 24 — concentric circles are the hand-drawn mic mark.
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
  loadFillProgress,
  loadQuiet,
  loadScale,
  loadSound,
  saveFillProgress,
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
const FIELD_ICONS = Object.freeze({
  amount: '₹',
  when: '◷',
  bank: '▣',
  ref: '#',
  scammer: '◎',
});
const BANK_CHIPS = Object.freeze(['PhonePe', 'Google Pay', 'Paytm', 'SBI', 'HDFC', 'ICICI', 'Axis']);
const PHASE_ORDER = Object.freeze(['GREET', 'ASK', 'CONFIRM', 'RESULTS']);
const AMOUNT_CHIPS = Object.freeze([
  { id: '2000', label: '₹2,000', value: '₹2,000', submit: true },
  { id: '5000', label: '₹5,000', value: '₹5,000', submit: true },
  { id: '10000', label: '₹10,000', value: '₹10,000', submit: true },
  { id: '25000', label: '₹25,000', value: '₹25,000', submit: true },
]);
const TIME_CHIPS = Object.freeze([
  { id: 'just', labelKey: 'chipJustNow', value: 'just now' },
  { id: '15', labelKey: 'chip15', value: '15 minutes ago' },
  { id: '30', labelKey: 'chip30', value: '30 minutes ago' },
  { id: '60', labelKey: 'chip1Hour', value: '1 hour ago' },
  { id: 'yesterday', labelKey: 'chipYesterday', value: 'yesterday' },
]);

function fieldValue(value, field, lang) {
  if (value === null || value === undefined || value === '') return t(lang, 'pending');
  if (field === 'amount') {
    const amount = Number(value);
    if (Number.isFinite(amount)) return `₹${amount.toLocaleString('en-IN')}`;
  }
  const text = typeof value === 'object'
    ? (value.label || value.at || t(lang, 'pending'))
    : String(value);
  return text.charAt(0).toLocaleUpperCase(lang) + text.slice(1);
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
  const [paymentError, setPaymentError] = useState(false);
  const [otherBankPrompt, setOtherBankPrompt] = useState(false);
  const [ack, setAck] = useState(savedRef.current?.ack || '');
  const [scale, setScale] = useState(loadScale);
  const [quiet, setQuiet] = useState(() => {
    const saved = savedRef.current;
    if (saved && typeof saved.whisper === 'boolean') return saved.whisper; // legacy key
    if (typeof saved?.quiet === 'boolean') return saved.quiet;
    return Boolean(loadQuiet());
  });
  const [sound, setSound] = useState(loadSound);
  const [journeyDone, setJourneyDone] = useState(loadFillProgress);
  const [reading, setReading] = useState(false);
  const [autoSend, setAutoSend] = useState(true);
  const [autoPending, setAutoPending] = useState(false);
  const [focusRequest, setFocusRequest] = useState(false);

  const submitRef = useRef(() => {});
  const autoTimer = useRef(null);
  const pendingText = useRef('');
  const previousInput = useRef('');
  const inputRef = useRef(null);
  const headingRef = useRef(null);
  const summaryRef = useRef(null);
  const callBarRef = useRef(null);
  const demoTimer = useRef(null);
  const phaseRef = useRef(state.phase);
  const currentRef = useRef(state.current);
  const stopRead = useRef(() => {});
  const previousPhaseIndex = useRef(PHASE_ORDER.indexOf(state.phase));
  const phaseIndex = PHASE_ORDER.indexOf(state.phase);
  const flow = phaseIndex >= previousPhaseIndex.current ? 'forward' : 'back';

  useEffect(() => {
    previousPhaseIndex.current = phaseIndex;
  }, [phaseIndex]);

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
    try {
      document.documentElement.dataset.quiet = quiet ? 'true' : 'false';
    } catch {
      // Quiet styling still applies to the shell via its own data attribute.
    }
  }, [quiet]);

  useEffect(() => {
    loadLanguageFont(lang).catch(() => {});
  }, [lang]);

  // Returning from the dialer can leave the call link focused (and visually
  // "glowing"). Clear that state on touch so the pill rests like any other
  // control until the user deliberately focuses it again.
  useEffect(() => {
    const clearCallFocus = () => {
      const bar = callBarRef.current;
      if (bar && document.activeElement === bar) bar.blur();
    };
    document.addEventListener('visibilitychange', clearCallFocus);
    window.addEventListener('pageshow', clearCallFocus);
    return () => {
      document.removeEventListener('visibilitychange', clearCallFocus);
      window.removeEventListener('pageshow', clearCallFocus);
    };
  }, []);

  useEffect(() => {
    phaseRef.current = state.phase;
    currentRef.current = state.current;
  }, [state.phase, state.current]);

  // A tap on "Type here" means the keyboard should be ready on the next screen,
  // including on touch devices where DictationZone deliberately does not autofocus.
  useEffect(() => {
    if (!focusRequest || state.phase !== 'ASK') return;
    inputRef.current?.focus();
    setFocusRequest(false);
  }, [focusRequest, state.phase]);

  useEffect(() => {
    if (focusRequest && state.phase === 'ASK') return;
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

  const handleTextChange = useCallback((raw, options = {}) => {
    const value = String(raw || '');
    const before = previousInput.current;
    previousInput.current = value;
    setDemoText('');
    setInput(value);
    if (options.source !== 'chip') setOtherBankPrompt(false);
    if (state.phase !== 'ASK' || demoBusy || options.source === 'chip') return;
    if (autoSend && isDictationBurst(before, value) && value.trim().length >= 8) {
      startAutoSend(value);
    } else if (value.length - before.length < 8) {
      // Any small edit, including a correction or deletion, cancels the ring.
      cancelAutoSend();
    }
  }, [state.phase, demoBusy, autoSend, startAutoSend, cancelAutoSend]);

  useEffect(() => {
    previousInput.current = '';
    setOtherBankPrompt(false);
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
    if (state.payments.length >= 10) return;
    const amount = text ? extractFacts(text, { now: new Date() }).fields.amount : null;
    if (amount) {
      dispatch({ type: 'ADD_PAYMENT', payment: { id: Date.now(), amount } });
      setPaymentInput('');
      setPaymentError(false);
      return;
    }
    setPaymentError(true);
  };

  const toggleJourneyDone = (id) => {
    setJourneyDone((current) => {
      const next = current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id];
      saveFillProgress(next);
      return next;
    });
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
    setPaymentError(false);
    setOtherBankPrompt(false);
    setJourneyDone([]);
    setAck('');
    setLang('en');
    setScale('100');
    setQuiet(false);
    setSound(false);
  };

  const goToField = useCallback((field) => {
    cancelAutoSend();
    dispatch({ type: 'ASK', field });
  }, [cancelAutoSend]);

  const totalPayments = state.payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
  const summary = composeSummary(state.fields, lang, state.payments);
  const headingText = state.phase === 'ASK' && state.current
    ? t(lang, QUESTION_KEYS[state.current])
    : state.phase === 'GREET'
      ? t(lang, 'headline')
      : state.phase === 'CONFIRM'
        ? t(lang, 'reviewTitle')
        : t(lang, 'documentsTitle');

  const generateText = t(lang, 'generateReports');
  // deslop-ignore-next-line 15 — the arrow is a genuine action suffix.
  const generateArrow = generateText.match(/(\s*[→↗])\s*$/);
  const generateLabel = generateArrow ? generateText.slice(0, generateArrow.index) : generateText;
  const generateSuffix = generateArrow ? generateArrow[1].trim() : '';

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

  // Only bank and time have real quick answers. The old "I don't know" chip
  // duplicated the single action button, so it is removed here, not hidden.
  const quickChips = state.current === 'bank'
    ? [
        ...BANK_CHIPS.map((name) => ({ id: name, label: name, value: name, submit: false })),
        { id: 'other', label: t(lang, 'chipOtherBank'), value: 'other bank', submit: false },
      ]
    : state.current === 'when'
      ? TIME_CHIPS.map((chip) => ({ id: chip.id, label: t(lang, chip.labelKey), value: chip.value, submit: true }))
      : state.current === 'amount'
        ? AMOUNT_CHIPS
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
    if (chip.id === 'other') {
      setOtherBankPrompt(true);
      handleTextChange('', { source: 'chip' });
    } else {
      handleTextChange(chip.value, { source: 'chip' });
    }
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

  const tipFor = state.current === 'ref'
    ? t(lang, 'tipUtr')
    : state.current === 'scammer'
      ? t(lang, 'tipScammer')
      : t(lang, 'tipDefault');

  return (
    <>
      <div className={state.phase === 'GREET' ? 'shell' : 'shell in-case'} data-quiet={quiet ? 'true' : 'false'}>
        <Header
          lang={lang}
          setLang={setLang}
          scale={scale}
          cycleScale={cycleScale}
          quiet={quiet}
          toggleQuiet={toggleQuiet}
        />
        <div className="notices">{notices}</div>

        <div className="screen-wrap" data-flow={flow} key={state.phase}>
          <ScreenBoundary
            message={t(lang, 'bugNote')}
            resetLabel={t(lang, 'startCase')}
            onReset={clearEverything}
          >
            <main className={state.phase === 'GREET' ? 'screen landing' : 'screen in-case'} data-testid={screenTestId}>
            {state.phase === 'GREET' ? (
              <div className="landing-grid">
                <section className="landing-copy">
                  <h1 ref={headingRef} tabIndex={-1} className="screen-title">{headingText}</h1>
                  <p className="hero-copy">{t(lang, 'productFrame')}</p>
                  <p className="frame-note">{t(lang, 'frameNote')}</p>
                  <p className="fineprint">{t(lang, 'noRecovery')}</p>
                  <section className="flow-strip" aria-label={t(lang, 'howItWorks')}>
                    <div className="flow-step"><span className="flow-number">1</span><span>{t(lang, 'stepSpeak')}</span></div>
                    <div className="flow-step"><span className="flow-number">2</span><span>{t(lang, 'stepCheck')}</span></div>
                    <div className="flow-step"><span className="flow-number">3</span><span>{t(lang, 'stepCopy')}</span></div>
                  </section>
                </section>

                <section className="launch-card">
                  <button
                    type="button"
                    className="primary full-width"
                    onClick={() => dispatch({ type: 'GREET', startedAt: Date.now() })}
                  >
                    {t(lang, 'startCase')}
                  </button>
                  <button
                    type="button"
                    className="type-link"
                    onClick={() => {
                      setFocusRequest(true);
                      dispatch({ type: 'GREET', startedAt: Date.now() });
                    }}
                  >
                    {t(lang, 'typeHere')}
                  </button>
                  <div className="demo-row">
                    {DEMOS.map((demo, index) => (
                      <button
                        key={demo.id}
                        type="button"
                        className="demo-button"
                        onClick={() => runDemo(demo)}
                        disabled={demoBusy}
                      >
                        {t(lang, index === 0 ? 'demoHinglishShort' : 'demoUpiShort')}
                      </button>
                    ))}
                  </div>
                </section>
              </div>
            ) : (
              <div className="case-layout">
                <aside className="case-rail">
                  <div className="case-status">
                    <Countdown
                      startedAt={state.startedAt}
                      lang={lang}
                      sound={sound}
                      toggleSound={toggleSound}
                      onReset={clearEverything}
                    />
                    <Rail fields={state.fields} current={state.current} lang={lang} onSelect={goToField} />
                  </div>
                </aside>
                <div className="case-main">
            {state.phase === 'ASK' && (
              <section className="question-card">
                <div className="question-head">
                  <span className="question-badge">
                    {t(lang, 'questionPrefix')}{FIELD_ORDER.indexOf(state.current) + 1}{t(lang, 'questionSuffix')}
                  </span>
                  {!quiet && features.quietMode && (
                    <button type="button" className="speaker" onClick={readAloud} aria-label={t(lang, reading ? 'stopReading' : 'readQuestion')}>
                      {t(lang, reading ? 'stopReading' : 'readAloud')}
                    </button>
                  )}
                </div>
                <h1 ref={headingRef} tabIndex={-1} className="question">
                  <span aria-live="polite" aria-atomic="true">{headingText}</span>
                </h1>
                <p className="tip-panel">{tipFor}</p>
                <DictationZone
                  lang={lang}
                  value={demoText || input}
                  fields={state.fields}
                  onChange={handleTextChange}
                  onSelect={onChip}
                  onSubmit={() => handleSubmit(demoText || input)}
                  onSkip={() => handleSubmit('', { skip: true })}
                  placeholder={t(lang, otherBankPrompt ? 'otherBankPlaceholder' : 'textPlaceholder')}
                  inputRef={inputRef}
                  chips={quickChips}
                  disabled={demoBusy}
                  autoSend={autoSend}
                  onToggleAutoSend={toggleAutoSend}
                  autoPending={autoPending}
                  onCancel={cancelAutoSend}
                />
                <p className="fineprint">{t(lang, 'scamTypeNote')}</p>
              </section>
            )}

            {state.phase === 'CONFIRM' && (
              <>
                <section className="review-card">
                  <div className="review-head">
                    <h1 ref={headingRef} tabIndex={-1} className="screen-title">{headingText}</h1>
                    <p className="review-subtitle">{t(lang, 'reviewSubtitle')}</p>
                  </div>
                  <table className="review-table">
                    <caption className="sr-only">{t(lang, 'reviewTitle')}</caption>
                    <thead>
                      <tr>
                        <th scope="col" className="sr-only">{t(lang, 'caseSlip')}</th>
                        <th scope="col" className="sr-only">{t(lang, 'reviewSubtitle')}</th>
                        <th scope="col" className="sr-only">{t(lang, 'edit')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {FIELD_ORDER.map((field) => (
                        <tr key={field} className="review-row">
                          <th scope="row" className="review-label-cell">
                            <span className="review-icon" aria-hidden="true">{FIELD_ICONS[field]}</span>
                            <span className="review-label">{t(lang, FIELD_LABEL_KEYS[field])}</span>
                          </th>
                          <td className="review-value">{fieldValue(state.fields[field], field, lang)}</td>
                          <td className="review-action">
                            <button
                              type="button"
                              className="edit-button"
                              aria-label={`${t(lang, 'edit')} ${t(lang, FIELD_LABEL_KEYS[field])}`}
                              onClick={() => dispatch({ type: 'ASK', field })}
                            >
                              {t(lang, 'edit')}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="sr-only" ref={summaryRef}>{summary}</p>
                </section>

                {features.multiPayment && (
                  <section className="card compact-card">
                    <p>{t(lang, 'morePayments')}</p>
                    {state.payments.length >= 10 ? (
                      <p>{t(lang, 'maxPayments')}</p>
                    ) : (
                      <>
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
                        {paymentAsked && (
                          <div className="actions">
                            <input
                              value={paymentInput}
                              onChange={(event) => {
                                setPaymentInput(event.target.value);
                                setPaymentError(false);
                              }}
                              placeholder={t(lang, 'amountQuestion')}
                              aria-label={t(lang, 'amountQuestion')}
                              inputMode="numeric"
                              enterKeyHint="done"
                            />
                            <button type="button" className="secondary" onClick={addPayment}>{t(lang, 'addPayment')}</button>
                            {paymentError && <p className="warning" role="alert">{t(lang, 'paymentInvalid')}</p>}
                          </div>
                        )}
                      </>
                    )}
                    {state.payments.length > 0 && (
                      <>
                        <ul className="payment-list tabular">
                          {state.payments.map((payment) => <li key={payment.id}>₹{Number(payment.amount).toLocaleString('en-IN')}</li>)}
                        </ul>
                        <p>{t(lang, 'paymentTotal')}: ₹{totalPayments.toLocaleString('en-IN')}</p>
                      </>
                    )}
                  </section>
                )}

                <section className="card compact-card" aria-label={t(lang, 'stopNow')}>
                  <h2>{t(lang, 'stopNow')}</h2>
                  <p>{advice.sentence}</p>
                  <p>{advice.firstAction}</p>
                </section>

                <button type="button" className="primary full-cta" onClick={() => dispatch({ type: 'RESULTS' })}>
                  {generateLabel}{generateSuffix && <span className="cta-arrow" aria-hidden="true"> {generateSuffix}</span>}
                </button>
              </>
            )}

            {state.phase === 'RESULTS' && (
              <>
                <h1 ref={headingRef} tabIndex={-1} className="sr-only">{headingText}</h1>
                <p className="hint">{t(lang, 'cannotFreeze')}</p>
                <section className="card compact-card" aria-label={t(lang, 'stopNow')}>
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
                    stamp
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
                        doneIds={journeyDone}
                        onToggleDone={toggleJourneyDone}
                      />
                    )}
                  </section>
                </Suspense>
              </>
            )}
                </div>
              </div>
            )}
          </main>
          </ScreenBoundary>
        </div>

        <footer className="footer">
          <p className="footer-note">{t(lang, storageOk ? 'trustNote' : 'savedFallback')}</p>
          {features.llm && <p className="sr-only">{t(lang, 'llmNote')}</p>}
        </footer>

        <a
          className="call-bar"
          href="tel:1930"
          aria-label={t(lang, 'call1930Bar')}
          ref={callBarRef}
          onClick={(event) => {
            if (window.matchMedia?.('(hover: none)').matches) event.currentTarget.blur();
          }}
        >
          <svg className="phone-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none">
            <path d="M6.5 3.5h3l1.2 4-2 1.4a12 12 0 0 0 6.4 6.4l1.4-2 4 1.2v3c0 1.1-.9 2-2 2A16.5 16.5 0 0 1 4.5 5.5c0-1.1.9-2 2-2Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          </svg>
          <span className="call-bar-short" aria-hidden="true">1930</span>
          <span className="call-bar-full" aria-hidden="true">{t(lang, 'callDock')}</span>
        </a>
      </div>
    </>
  );
}
