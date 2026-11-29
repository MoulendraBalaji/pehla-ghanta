import React, { lazy, Suspense, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import features, { enabledLanguages } from './features.js';
import { createInitialState, dialogueReducer, isYesPhrase, QUESTION_KEYS } from './shared/dialogue.js';
import { extractFacts } from './shared/engine.js';
import { composeAll, composeSummary } from './shared/compose.js';
import { FIELD_ORDER } from './shared/schema.js';
import { t } from './shared/strings.js';
import { loadCase, saveCase, clearCase } from './storage.js';
import { timeLeft, pad } from './countdown.js';
import { createRecognition, getRecognitionSupport, speakText } from './speech.js';
import { DEMOS } from './demo.js';
import { useNow } from './hooks.js';
import { loadDesignFonts, loadLanguageFont } from './fonts.js';
import GoldenHourSky from './GoldenHourSky.jsx';
import GhantaMic from './GhantaMic.jsx';
import { flyFacts } from './factFlight.js';
import { withSunWipe } from './viewTransition.js';
import { playBell } from './bell.js';
import { track } from './metrics.js';

const ResultsPanel = lazy(() => import('./ResultsPanel.jsx'));
const Journey = lazy(() => import('./Journey.jsx'));

const LANG_LABELS = Object.freeze({ en: 'English', hi: 'हिन्दी', te: 'తెలుగు', ta: 'தமிழ்' });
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
  const [interim, setInterim] = useState('');
  const [words, setWords] = useState([]);
  const [listening, setListening] = useState(false);
  const [micEnabled, setMicEnabled] = useState(true);
  const [whisper, setWhisper] = useState(Boolean(savedRef.current?.whisper));
  const [demoBusy, setDemoBusy] = useState(false);
  const [demoText, setDemoText] = useState('');
  const [storageOk, setStorageOk] = useState(true);
  const [paymentAsked, setPaymentAsked] = useState(false);
  const [paymentDeclined, setPaymentDeclined] = useState(false);
  const [paymentInput, setPaymentInput] = useState('');
  const [rippleKey, setRippleKey] = useState(0);
  const [ack, setAck] = useState(savedRef.current?.ack || '');
  const [countdownSr, setCountdownSr] = useState('');
  const srMinuteRef = useRef(null);

  const recognitionRef = useRef(null);
  const submitRef = useRef(() => {});
  const inputRef = useRef(null);
  const summaryRef = useRef(null);
  const demoTimer = useRef(null);
  const phaseRef = useRef(state.phase);
  const currentRef = useRef(state.current);
  const manualStopRef = useRef(false);
  const loopRef = useRef(false);
  const listeningRef = useRef(false);
  const speakStopRef = useRef(() => {});
  const storyDoneRef = useRef(false);
  const now = useNow(1000);
  const skyNow = useNow(30_000);
  const support = useMemo(() => getRecognitionSupport(), []);

  const setListeningState = useCallback((value) => {
    listeningRef.current = Boolean(value);
    setListening(Boolean(value));
  }, []);

  const showResults = useCallback(() => {
    withSunWipe(() => {
      dispatch({ type: 'RESULTS' });
      playBell();
      track('results');
    });
  }, []);

  const startListening = useCallback(() => {
    if (typeof window === 'undefined') return;
    window.setTimeout(() => {
      if (recognitionRef.current && !listeningRef.current && loopRef.current && !whisper) {
        setListeningState(recognitionRef.current.start());
      }
    }, 250);
  }, [whisper, setListeningState]);

  useEffect(() => {
    const ok = saveCase({ ...state, lang, whisper, ack });
    setStorageOk(ok);
  }, [state, lang, whisper, ack]);

  useEffect(() => {
    if (!support.supported) {
      setMicEnabled(false);
      track('mic_fallback');
      setNotice(t(lang, support.reason === 'insecure' ? 'micInsecure' : 'micUnsupported'));
    }
  }, [support.supported, support.reason, lang]);

  useEffect(() => {
    if (features.design) loadDesignFonts().catch(() => {});
  }, []);

  useEffect(() => {
    if (lang === 'te' && features.telugu) loadLanguageFont('te').catch(() => {});
    if (lang === 'ta' && features.tamil) loadLanguageFont('ta').catch(() => {});
  }, [lang]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    if (features.factFlight && state.phase === 'CONFIRM') {
      if (!inputRef.current || !summaryRef.current) return;
      flyFacts(state.fields, inputRef.current, summaryRef.current);
      track('fact_flight');
    }
  }, [state.phase]);

  const handleSubmit = useCallback((raw, options = {}) => {
    const text = String(raw || '').trim();
    if (!text && !options.skip) return;
    storyDoneRef.current = true;
    if (state.phase === 'CONFIRM' && isYesPhrase(text)) {
      showResults();
      setInput('');
      setInterim('');
      track(options.fromMic ? 'story_mic' : options.fromDemo ? 'story_demo' : 'story');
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
      setWords((previous) => [...previous, ...safeText.split(/\s+/).filter(Boolean)].slice(-40));
      if (options.fromMic && whisper && typeof navigator.vibrate === 'function') navigator.vibrate(35);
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
    setInterim('');
    track(options.fromMic ? 'story_mic' : options.fromDemo ? 'story_demo' : options.skip ? 'skip' : 'story');
  }, [state.phase, whisper, showResults]);

  useEffect(() => {
    submitRef.current = handleSubmit;
  }, [handleSubmit]);

  useEffect(() => {
    phaseRef.current = state.phase;
    currentRef.current = state.current;
    if (state.phase === 'RESULTS') {
      manualStopRef.current = true;
      recognitionRef.current?.stop();
      setListeningState(false);
    }
  }, [state.phase, state.current, setListeningState]);

  useEffect(() => {
    if (!support.supported || !micEnabled) {
      recognitionRef.current = null;
      return undefined;
    }
    const recognition = createRecognition({
      lang: lang === 'hi' ? 'hi-IN' : 'en-IN',
      whisper: features.whisperMode && whisper,
      onInterim: (partial) => {
        setInterim(partial);
        setRippleKey((value) => value + 1);
      },
      onFinal: (finalText) => {
        setRippleKey((value) => value + 1);
        submitRef.current(finalText, {
          fromMic: true,
          field: phaseRef.current === 'ASK' ? currentRef.current : undefined,
        });
      },
      onError: (error) => {
        setListeningState(false);
        if (!/no-speech|aborted/i.test(error)) loopRef.current = false;
        if (/not-allowed|service-not-allowed|denied/i.test(error)) {
          manualStopRef.current = true;
          setMicEnabled(false);
          track('mic_fallback');
          setNotice(t(lang, 'micDenied'));
        } else if (!/no-speech|aborted/i.test(error)) {
          setNotice(t(lang, 'micUnsupported'));
        }
      },
      onEnd: () => {
        setListeningState(false);
      },
    });
    recognitionRef.current = recognition;
    return () => recognition?.stop();
  }, [support.supported, micEnabled, lang, whisper, setListeningState]);

  useEffect(() => {
    if (!features.voiceLoop || !loopRef.current || whisper || !support.supported || !micEnabled || !storyDoneRef.current) {
      return undefined;
    }
    let text = '';
    if (state.phase === 'ASK' && state.current) {
      text = t(lang, QUESTION_KEYS[state.current]);
    } else if (state.phase === 'CONFIRM') {
      text = `${composeSummary(state.fields, lang, state.payments)} ${t(lang, 'sayYes')}`;
    } else {
      return undefined;
    }
    const stop = speakText(text, lang, startListening, startListening);
    speakStopRef.current = stop;
    return () => {
      stop();
      speakStopRef.current = () => {};
    };
  }, [state.phase, state.current, lang, whisper, support.supported, micEnabled, startListening]);

  useEffect(() => () => window.clearInterval(demoTimer.current), []);

  const toggleMic = () => {
    speakStopRef.current();
    if (!recognitionRef.current) {
      setNotice(t(lang, 'micUnsupported'));
      return;
    }
    if (listeningRef.current) {
      manualStopRef.current = true;
      loopRef.current = false;
      recognitionRef.current.stop();
      setListeningState(false);
    } else {
      manualStopRef.current = false;
      loopRef.current = features.voiceLoop && !whisper;
      setListeningState(recognitionRef.current.start());
    }
  };

  const runDemo = (demo) => {
    if (demoBusy) return;
    window.clearInterval(demoTimer.current);
    track('demo');
    setLang(demo.lang);
    setDemoBusy(true);
    setDemoText('');
    let index = 0;
    demoTimer.current = window.setInterval(() => {
      index += 4;
      setDemoText(demo.text.slice(0, index));
      if (index >= demo.text.length) {
        window.clearInterval(demoTimer.current);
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
    loopRef.current = false;
    speakStopRef.current();
    storyDoneRef.current = false;
    clearCase();
    dispatch({ type: 'RESET' });
    setInput('');
    setWords([]);
    setNotice('');
    setPaymentAsked(false);
    setPaymentDeclined(false);
    setPaymentInput('');
    setAck('');
    setLang('en');
  };

  const remaining = timeLeft(state.startedAt, now);

  useEffect(() => {
    if (state.phase === 'GREET' || !state.startedAt) {
      srMinuteRef.current = null;
      setCountdownSr('');
      return;
    }
    const minutes = remaining.expired ? 0 : remaining.minutes;
    const milestone = remaining.expired || minutes % 10 === 0 || minutes === 5 || minutes === 1;
    if (!milestone || srMinuteRef.current === minutes) return;
    srMinuteRef.current = minutes;
    setCountdownSr(t(lang, 'countdownSr').replace('{minutes}', String(minutes)));
  }, [remaining.expired, remaining.minutes, state.phase, state.startedAt, lang]);

  const totalPayments = state.payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
  const summary = composeSummary(state.fields, lang, state.payments);
  const question = state.phase === 'ASK' && state.current
    ? t(lang, QUESTION_KEYS[state.current])
    : t(lang, 'storyPrompt');

  const countdownLevel = remaining.expired || remaining.totalMs < 30 * 60_000
    ? 'brick'
    : remaining.totalMs < 60 * 60_000 ? 'amber' : 'ink';

  const countdownBlock = state.phase !== 'GREET' && (
    <>
      <section className="countdown" role="timer" aria-live="off" data-level={countdownLevel}>
        <span className="countdown-label">{t(lang, 'firstHour')}</span>
        {remaining.expired ? (
          <strong className="countdown-done">{t(lang, 'countdownDone')}</strong>
        ) : (
          <span className="countdown-digits">
            <span className="digit">{pad(remaining.hours)}</span>
            <span className="colon">:</span>
            <span className="digit">{pad(remaining.minutes)}</span>
            <span className="colon">:</span>
            <span className="digit">{pad(remaining.seconds)}</span>
          </span>
        )}
      </section>
      <p className="sr-only" aria-live="polite" aria-atomic="true">{countdownSr}</p>
    </>
  );

  const notices = (
    <>
      {notice && <p className="notice" role="status">{notice}</p>}
      {state.warnings.map((code) => (
        <p className="warning" role="status" key={code}>{t(lang, WARNING_KEYS[code] || code)}</p>
      ))}
      <p className="fineprint">{t(lang, 'sensitiveNote')}</p>
    </>
  );

  const resultsBlock = state.phase === 'RESULTS' && (
    <>
      <p className="hint">{t(lang, 'cannotFreeze')}</p>
      <button type="button" className="secondary back" onClick={() => dispatch({ type: 'CONFIRM' })}>
        {t(lang, 'edit')}
      </button>
      <Suspense fallback={<p className="notice">{t(lang, 'results')}…</p>}>
        <ResultsPanel
          fields={state.fields}
          lang={lang}
          payments={state.payments}
          silent={features.whisperMode && whisper}
          stamp={features.design}
          share={features.whatsapp}
        />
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
      </Suspense>
    </>
  );

  return (
    <div className={features.design ? 'shell design-on' : 'shell'}>
      {features.design && <GoldenHourSky now={skyNow} startedAt={state.phase === 'GREET' ? null : state.startedAt} />}
      <header className="topbar">
        <div>
          <p className="eyebrow">{t(lang, 'tagline')}</p>
          <h1>{t(lang, 'appTitle')}</h1>
        </div>
        <div className="chips" aria-label={t(lang, 'langLabel')}>
          {enabledLanguages.map((code) => (
            <button
              key={code}
              type="button"
              className={code === lang ? 'chip active' : 'chip'}
              onClick={() => withSunWipe(() => setLang(code))}
            >
              {LANG_LABELS[code]}
            </button>
          ))}
        </div>
      </header>

      {state.phase === 'RESULTS' ? (
        <>
          {resultsBlock}
          {countdownBlock}
          {notices}
        </>
      ) : (
        <>
          {countdownBlock}
          {notices}
        </>
      )}

      {state.phase === 'GREET' && (
        <section className="card welcome">
          <h2>{t(lang, 'storyPrompt')}</h2>
          <button type="button" className="primary" onClick={() => {
            dispatch({ type: 'GREET', startedAt: Date.now() });
            loopRef.current = features.voiceLoop && !whisper && micEnabled && support.supported;
            if (loopRef.current) {
              const listen = startListening;
              speakStopRef.current = speakText(t(lang, 'storyPrompt'), lang, listen, listen);
            }
            track('greet');
          }}>
            {t(lang, 'start')}
          </button>
          <div className="demo-row">
            <span>{t(lang, 'demo')}</span>
            {DEMOS.map((demo) => (
              <button key={demo.id} type="button" className="chip" onClick={() => runDemo(demo)} disabled={demoBusy}>
                {t(lang, demo.labelKey)}
              </button>
            ))}
          </div>
        </section>
      )}

      {state.phase === 'ASK' && (
      <section className="card input-card" ref={inputRef}>
        <div className="question-announce" aria-live="polite" aria-atomic="true">
          <h2>{question}</h2>
        </div>
        {features.whisperMode && (
          <div className="whisper-row">
            <button
              type="button"
              className={whisper ? 'chip active' : 'chip'}
              onClick={() => setWhisper((value) => !value)}
            >
              {t(lang, 'whisperMode')}
            </button>
            <small>{t(lang, 'whisperNote')}</small>
          </div>
        )}
        <textarea
          value={demoText || input}
          onChange={(event) => {
            setDemoText('');
            setInput(event.target.value);
          }}
          rows={3}
          placeholder={t(lang, 'textPlaceholder')}
          aria-label={question}
        />
        {interim && <p className="interim">{interim}</p>}
        {words.length > 0 && (
          <p className="word-rise" aria-label={`${words.length} words`}>
            {words.slice(-40).map((word, index) => (
              <span key={`${word}-${index}`} style={{ animationDelay: `${Math.min(index, 40) * 20}ms` }}>
                {word}{' '}
              </span>
            ))}
          </p>
        )}
        <div className="mic-stage">
          <GhantaMic
            label={t(lang, listening ? 'micStop' : 'micStart')}
            listening={listening}
            disabled={!micEnabled}
            onClick={toggleMic}
            rippleKey={rippleKey}
          />
        </div>
        <div className="actions mic-actions">
          <button type="button" className="secondary" onClick={() => handleSubmit(input)} disabled={!input.trim()}>
            {t(lang, 'send')}
          </button>
          <button type="button" className="secondary" onClick={() => handleSubmit('', { skip: true })}>
            {t(lang, 'skip')}
          </button>
        </div>
        <span className="hint">{t(lang, 'scamTypeNote')}</span>
      </section>
      )}

      {state.phase === 'CONFIRM' && (
        <section className="card confirm">
          <h2>{t(lang, 'summaryTitle')}</h2>
          <p className="summary" ref={summaryRef}>{summary}</p>
          <div className="edit-row">
            {FIELD_ORDER.map((field) => (
              <button key={field} type="button" className="chip" onClick={() => dispatch({ type: 'ASK', field })}>
                {t(lang, 'edit')}: {t(lang, FIELD_LABEL_KEYS[field])}
              </button>
            ))}
          </div>
          {features.multiPayment && (
            <div className="multi-payment">
              <p>{t(lang, 'morePayments')}</p>
              {!paymentAsked && !paymentDeclined && (
                <div className="actions">
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      setPaymentAsked(true);
                      setPaymentDeclined(false);
                    }}
                  >
                    {t(lang, 'yes')}
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      setPaymentAsked(false);
                      setPaymentDeclined(true);
                    }}
                  >
                    {t(lang, 'no')}
                  </button>
                </div>
              )}
              {!paymentAsked && paymentDeclined && (
                <p className="payment-declined">
                  {t(lang, 'noMorePayments')}{' '}
                  <button type="button" className="link" onClick={() => setPaymentDeclined(false)}>
                    {t(lang, 'change')}
                  </button>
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
              ) : (
                <p>{t(lang, 'maxPayments')}</p>
              )}
              {state.payments.length > 0 && (
                <>
                  <ul className="payment-list">
                    {state.payments.map((payment) => (
                      <li key={payment.id}>₹{Number(payment.amount).toLocaleString('en-IN')}</li>
                    ))}
                  </ul>
                  <p>{t(lang, 'paymentTotal')}: ₹{totalPayments.toLocaleString('en-IN')}</p>
                </>
              )}
            </div>
          )}
          <button type="button" className="primary" onClick={showResults}>
            {t(lang, 'seeResults')}
          </button>
          {features.voiceLoop && <p className="hint">{t(lang, 'sayYes')}</p>}
        </section>
      )}

      <footer className="footer">
        <button type="button" className="link" onClick={clearEverything}>{t(lang, 'clearAll')}</button>
        <p className="fineprint">{t(lang, storageOk ? 'savedNote' : 'savedFallback')}</p>
        <p className="fineprint">{t(lang, 'noRecovery')}</p>
        <p className="fineprint" hidden={state.phase === 'RESULTS'}>{t(lang, 'cannotFreeze')}</p>
        {features.llm && <p className="fineprint">{t(lang, 'llmNote')}</p>}
        {features.metrics && <p className="fineprint">{t(lang, 'metricsOn')}</p>}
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
