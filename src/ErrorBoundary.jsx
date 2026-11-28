import React, { useState } from 'react';
import { extractFacts } from './shared/engine.js';
import { composeAll } from './shared/compose.js';
import { t } from './shared/strings.js';

function TextMode() {
  const [lang, setLang] = useState('en');
  const [text, setText] = useState('');
  const [output, setOutput] = useState(null);

  const makeText = () => {
    const facts = extractFacts(text, { now: new Date() }).fields;
    setOutput(composeAll(facts, lang));
  };

  return (
    <main className="text-mode">
      <h1>{t(lang, 'appTitle')}</h1>
      <p className="notice" role="alert">{t(lang, 'bugNote')}</p>
      <div className="chips" aria-label={t(lang, 'langLabel')}>
        {['en', 'hi'].map((code) => (
          <button
            key={code}
            type="button"
            className={code === lang ? 'chip active' : 'chip'}
            onClick={() => setLang(code)}
          >
            {code === 'en' ? 'English' : 'हिन्दी'}
          </button>
        ))}
      </div>
      <h2>{t(lang, 'textMode')}</h2>
      <p>{t(lang, 'textModeHelp')}</p>
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={5}
        placeholder={t(lang, 'textPlaceholder')}
      />
      <button type="button" className="primary" onClick={makeText} disabled={!text.trim()}>
        {t(lang, 'makeText')}
      </button>
      {output && (
        <div className="text-mode-output">
          <h3>{t(lang, 'callTitle')}</h3>
          <pre>{output.call1930}</pre>
          <h3>{t(lang, 'bankTitle')}</h3>
          <pre>{output.bankFreeze}</pre>
          <h3>{t(lang, 'portalTitle')}</h3>
          <pre>{output.portalComplaint}</pre>
        </div>
      )}
    </main>
  );
}

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    // Do not log the error object: it may contain a transcript or field values.
  }

  render() {
    if (this.state.hasError) return <TextMode />;
    return this.props.children;
  }
}
