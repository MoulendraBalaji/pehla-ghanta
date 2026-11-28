import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import App from '../src/App.jsx';
import GoldenHourSky from '../src/GoldenHourSky.jsx';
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

describe('server-rendered UI', () => {
  it('renders the initial screen without browser APIs', () => {
    const html = renderToStaticMarkup(React.createElement(App));
    expect(html).toContain(STRINGS.en.appTitle);
    expect(html).toContain(STRINGS.en.storyPrompt);
    expect(html).toContain(STRINGS.en.start);
    expect(html).toContain('class="sky"');
    expect(html).not.toMatch(/guarantee|will recover|refund assured|We cannot/i);
  });

  it('moves the sun across the three-hour session window', () => {
    const startedAt = 1000;
    const cycle = 3 * 60 * 60 * 1000;
    const start = renderToStaticMarkup(React.createElement(GoldenHourSky, { now: startedAt, startedAt }));
    const middle = renderToStaticMarkup(React.createElement(GoldenHourSky, {
      now: startedAt + cycle / 2,
      startedAt,
    }));
    const dusk = renderToStaticMarkup(React.createElement(GoldenHourSky, {
      now: startedAt + cycle,
      startedAt,
    }));
    expect(start).toContain('translate(20.0 130.0)');
    expect(middle).toContain('translate(220.0 25.0)');
    expect(dusk).toContain('translate(420.0 130.0)');
    expect(dusk).toContain('class="sky-layer sky-dusk" style="opacity:1"');
  });

  it('renders report cards with extra payments and no recovery promises', () => {
    const html = renderToStaticMarkup(React.createElement(ResultsPanel, {
      fields,
      lang: 'en',
      payments: [{ amount: 500 }],
      stamp: true,
      share: true,
    }));
    expect(html).toContain('Additional payments: ₹500. Total: ₹500.');
    expect(html).toContain('40 minutes ago (2026-01-15T11:20:00.000Z)');
    expect(html).toContain('class="result-card stamped"');
    expect(html).toContain('wa.me/?text=');
    expect(html).not.toMatch(/guarantee|will recover|refund assured|We cannot/i);
  });
});
