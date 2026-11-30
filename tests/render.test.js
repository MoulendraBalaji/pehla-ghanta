import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App.jsx';
import ResultsPanel from '../src/ResultsPanel.jsx';
import { STRINGS } from '../src/shared/strings.js';

const fields = {
  amount: 2500,
  when: { label: '40 minutes ago', at: '2026-01-15T11:20:00.000Z' },
  bank: 'ICICI Bank',
  ref: '123456789',
  scammer: 'a@ybl',
  scamType: 'collect_request',
};

function renderApp(phase = 'GREET', lang = 'en', current = null) {
  const saved = {
    phase,
    lang,
    startedAt: Date.now(),
    current,
    fields,
    warnings: [],
    redacted: false,
    payments: [],
  };
  vi.stubGlobal('window', {
    localStorage: {
      getItem: () => JSON.stringify({ savedAt: Date.now(), value: saved }),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    },
    location: { hostname: 'localhost' },
    matchMedia: () => ({ matches: false }),
  });
  return renderToStaticMarkup(React.createElement(App));
}

afterEach(() => vi.unstubAllGlobals());

describe('server-rendered UI', () => {
  it('renders the open screen with the product frame and no input box', () => {
    const html = renderApp();
    expect(html).toContain('data-testid="screen-open"');
    expect(html).toContain(STRINGS.en.headline);
    expect(html).toContain(STRINGS.en.productFrame);
    expect(html).toContain(STRINGS.en.frameNote);
    expect(html).toContain(STRINGS.en.startCase);
    expect(html).not.toContain('<textarea');
    expect(html).toContain(STRINGS.en.noRecovery);
    expect(html).toContain(STRINGS.en.cannotFreeze);
    expect(html).not.toMatch(/guarantee|will recover|refund assured/i);
  });

  it('renders all four screen roots in English and Hindi', () => {
    const ids = { GREET: 'screen-open', ASK: 'screen-tell', CONFIRM: 'screen-check', RESULTS: 'screen-documents' };
    for (const lang of ['en', 'hi']) {
      for (const [phase, id] of Object.entries(ids)) {
        expect(renderApp(phase, lang, phase === 'ASK' ? 'bank' : null)).toContain(`data-testid="${id}"`);
      }
    }
  });

  it('has exactly one question heading on the tell screen', () => {
    for (const lang of ['en', 'hi']) {
      const html = renderApp('ASK', lang, 'bank');
      expect(html.match(/<h1\b/g)).toHaveLength(1);
      expect(html).toContain(STRINGS[lang].bankQuestion);
      expect(html).toContain('aria-live="polite"');
      expect(html).toContain(STRINGS[lang].dictationReady);
      expect(html).toContain('class="highlight-layer"');
      expect(html).toContain(`aria-label="${STRINGS[lang].autoSend}"`);
      expect(html).toContain('PhonePe');
      expect(html).not.toContain('data-testid="screen-open"');
    }
  });

  it('has no textarea on check, documents or open screens', () => {
    for (const phase of ['GREET', 'CONFIRM', 'RESULTS']) {
      expect(renderApp(phase)).not.toContain('<textarea');
    }
  });

  it('shows the freeze limit once at the top of the documents screen', () => {
    const html = renderApp('RESULTS');
    expect(html).toContain(`<p class="hint">${STRINGS.en.cannotFreeze}</p>`);
    expect(html.match(/We cannot freeze money/g)).toHaveLength(2);
    expect(html).toMatch(/class="fineprint" hidden=""/);
  });

  it('renders report cards with extra payments and no recovery promises', () => {
    const html = renderToStaticMarkup(React.createElement(ResultsPanel, {
      fields,
      lang: 'en',
      payments: [{ amount: 500 }],
      stamp: true,
      share: true,
    }));
    expect(html).toContain('Additional payments: ₹500. Total paid: ₹3,000.');
    expect(html).toContain('40 minutes ago (about 4:50 PM IST)');
    expect(html).toContain('class="result-card stamped"');
    expect(html).toContain('wa.me/?text=');
    expect(html).not.toMatch(/guarantee|will recover|refund assured|We cannot/i);
  });

  it('localizes case slip times, skipped state, and edit guidance in Hindi mode', () => {
    const saved = {
      phase: 'CONFIRM',
      lang: 'hi',
      startedAt: Date.now(),
      current: null,
      fields: {
        ...fields,
        when: { label: '20 minutes ago', at: '2026-01-15T11:40:00.000Z' },
        ref: 'pending',
      },
      warnings: [],
      redacted: false,
      payments: [],
    };
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => JSON.stringify({ savedAt: Date.now(), value: saved }),
        setItem: vi.fn(),
        removeItem: vi.fn(),
      },
      location: { hostname: 'localhost' },
      matchMedia: () => ({ matches: false }),
    });
    const html = renderToStaticMarkup(React.createElement(App));
    expect(html).toContain('₹2,500');
    expect(html).toContain('20 मिनट पहले');
    expect(html).toContain(STRINGS.hi.skippedState);
    expect(html).not.toContain('20 minutes ago');
    expect(html).not.toContain('Edit दबाएँ');
  });
});
