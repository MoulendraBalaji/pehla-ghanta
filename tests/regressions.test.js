import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { extractAmount, extractFacts, extractIds, extractTime, redact } from '../src/shared/engine.js';
import { createInitialState, dialogueReducer } from '../src/shared/dialogue.js';
import { STRINGS } from '../src/shared/strings.js';

// IST 15:30 on 30 Nov 2026
const NOW = new Date('2026-11-30T10:00:00Z');

describe('clock times', () => {
  it('parses "N baje" without NaN', () => {
    expect(extractTime('7 baje subah', NOW).label).toBe('7:00 AM IST');
    expect(extractTime('10 baje', NOW).label).toBe('10:00 AM IST');
    expect(extractTime('सात बजे', NOW)).toBeNull();
    expect(extractTime('8 बजे शाम', NOW).label).toBe('8:00 PM IST');
  });

  it('always yields a valid timestamp for baje', () => {
    expect(Number.isNaN(Date.parse(extractTime('7 baje subah', NOW).at))).toBe(false);
  });

  it('rejects impossible clock values', () => {
    expect(extractTime('25:99', NOW)).toBeNull();
    expect(extractTime('30 baje', NOW)).toBeNull();
  });

  it('never returns a time in the future', () => {
    const threeAmIst = new Date('2026-11-30T21:30:00Z');
    const result = extractTime('11:30 pm', threeAmIst);
    expect(new Date(result.at).getTime()).toBeLessThanOrEqual(threeAmIst.getTime());
  });
});

describe('amount is not confused with times or spoken digits', () => {
  it('ignores the hour in "10 baje"', () => {
    expect(extractAmount('maine 10 baje transfer kiya 4500')).toBe(4500);
  });

  it('keeps an amount that sits next to a relative time', () => {
    expect(extractAmount('3 din pehle 25000 gaye')).toBe(25000);
    expect(extractAmount('20 minutes pehle 5000 gaye')).toBe(5000);
  });

  it('does not read spoken digits as an amount', () => {
    expect(extractAmount('one two three four five six')).toBeNull();
  });

  it('still reads real word amounts', () => {
    expect(extractAmount('ek lakh pachaas hazaar rupaye')).toBe(150000);
    expect(extractAmount('do hazaar rupees')).toBe(2000);
  });
});

describe('Aadhaar guard', () => {
  it('keeps a UPI ref that is explicitly labelled, even near "Aadhaar"', () => {
    const ids = extractIds('UPI reference 412345678901 Aadhaar card verification call');
    expect(ids.ref).toBe('412345678901');
  });

  it('still drops the number that Aadhaar labels', () => {
    const ids = extractIds('aadhaar 123456789012 and UPI ref 412345678901');
    expect(ids.ref).toBe('412345678901');
    expect(ids.discardedAadhaar).toBe(true);
  });

  it('drops an unlabelled 12-digit number next to Aadhaar', () => {
    const ids = extractIds('my aadhaar number is 123456789012');
    expect(ids.ref).toBeNull();
    expect(ids.discardedAadhaar).toBe(true);
  });
});

describe('redaction', () => {
  it('redacts "code" and "password" secrets', () => {
    expect(redact('mera code 998877 unhone maanga').text).toContain('[REDACTED]');
    expect(redact('mera code 998877 unhone maanga').text).not.toContain('998877');
    expect(redact('password 884412').text).not.toContain('884412');
  });

  it('redacts digits spoken as words', () => {
    expect(redact('my otp was one two three four five six').text).toBe('my otp was [REDACTED]');
    expect(redact('pin is four three two one').text).toBe('pin is [REDACTED]');
  });

  it('does not redact ordinary sentences', () => {
    expect(redact('he said one thing and two others').changed).toBe(false);
    expect(redact('I sent 1200 rupees').text).toBe('I sent 1200 rupees');
  });

  it('never leaks a spoken secret into extracted fields', () => {
    const facts = extractFacts('my pin is four three two one, sent 900 rupees', { now: NOW });
    expect(facts.safeText).not.toMatch(/four three two one/);
    expect(facts.fields.amount).toBe(900);
  });
});

describe('postal PIN codes are not secrets', () => {
  it('keeps "pin code 560001" and "पिन कोड 560001"', () => {
    expect(redact('pin code 560001').text).toBe('pin code 560001');
    expect(redact('पिन कोड 560001').text).toBe('पिन कोड 560001');
  });
});

describe('spaced secrets and Aadhaar scrubbing', () => {
  it('redacts spaced OTP digits and never reads them as an amount', () => {
    expect(redact('mera otp 99 88 77').text).not.toContain('99 88 77');
    const facts = extractFacts('mera otp 99 88 77', { now: NOW });
    expect(facts.safeText).not.toContain('99 88 77');
    expect(facts.fields.amount).toBeNull();
  });

  it('removes an Aadhaar number from safeText while keeping the warning', () => {
    const facts = extractFacts('aadhaar 123456789012', { now: NOW });
    expect(facts.warnings).toContain('aadhaar_ignored');
    expect(facts.safeText).not.toContain('123456789012');
    expect(facts.fields.ref).toBeNull();
  });

  it('does not store a discarded Aadhaar number through the short-answer fallback', () => {
    const facts = extractFacts('aadhaar 123456789012', { now: NOW });
    const state = { ...createInitialState(1000), phase: 'ASK', current: 'ref' };
    const next = dialogueReducer(state, {
      type: 'STORY',
      text: facts.safeText,
      facts: facts.fields,
      warnings: facts.warnings,
      redacted: facts.redacted,
      now: NOW,
    });
    expect(next.fields.ref).toBeNull();
  });
});

describe('restored payment state', () => {
  it('drops malformed payment entries instead of crashing the renderer', () => {
    const state = createInitialState(1000, {
      phase: 'CONFIRM',
      payments: [null, {}, { amount: 'x' }, { amount: 500 }, { id: 7, amount: '250' }],
    });
    expect(state.payments).toEqual([{ id: 3, amount: 500 }, { id: 7, amount: 250 }]);
    expect(state.payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0)).toBe(750);
  });
});

describe('quick chips do not auto-send', () => {
  const SRC = fileURLToPath(new URL('../src', import.meta.url));

  it('marks chip-originated text so the 2.5 second timer is skipped', () => {
    const app = fs.readFileSync(path.join(SRC, 'App.jsx'), 'utf8');
    expect(app).toContain("handleTextChange(chip.value, { source: 'chip' })");
    expect(app).toContain("options.source === 'chip'");
    expect(app).toContain("chip.id === 'other'");
    expect(app).toContain("handleTextChange('', { source: 'chip' })");
  });

  it('does not render an in-textarea microphone trigger', () => {
    const zone = fs.readFileSync(path.join(SRC, 'DictationZone.jsx'), 'utf8');
    expect(zone).not.toContain('mic-button');
    expect(zone).not.toContain('mic-waves');
  });
});

describe('restrained glass layer', () => {
  const SRC = fileURLToPath(new URL('../src', import.meta.url));
  const ROOT = fileURLToPath(new URL('..', import.meta.url));

  it('keeps backdrop-filter out of the minimal layer', () => {
    const minimal = fs.readFileSync(path.join(SRC, 'minimal.css'), 'utf8');
    expect(minimal).not.toMatch(/backdrop-filter/i);
  });

  it('declares shared tokens, a static backdrop, @supports and reduced transparency', () => {
    const styles = fs.readFileSync(path.join(SRC, 'styles.css'), 'utf8');
    expect(styles).toContain('--glass-surface:');
    expect(styles).toContain('--glass-blur:');
    expect(styles).toContain('@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))');
    expect(styles).toContain('@media (prefers-reduced-transparency: reduce)');
    expect(styles.match(/radial-gradient\(/g)).toHaveLength(4);
  });

  it('ships a built-CSS glass budget guard', () => {
    const script = fs.readFileSync(path.join(ROOT, 'scripts', 'glass-budget.mjs'), 'utf8');
    expect(script).toContain('const BUDGET = 8;');
    expect(script).toContain('minimal.css backdrop-filter references');
  });
});

describe('opt-in motion', () => {
  const SRC = fileURLToPath(new URL('../src', import.meta.url));

  it('removes blanket animation and highlight suppression from the minimal layer', () => {
    const minimal = fs.readFileSync(path.join(SRC, 'minimal.css'), 'utf8');
    expect(minimal).not.toMatch(/animation:\s*none\s*!important/);
    expect(minimal).not.toMatch(/transition:\s*none\s*!important/);
    expect(minimal).not.toMatch(/\.highlight-layer[^}]*display:\s*none\s*!important/);
    expect(minimal).not.toMatch(/\.send-rule[^}]*display:\s*none/);
  });

  it('gates motion behind no-preference and keeps final states', () => {
    const styles = fs.readFileSync(path.join(SRC, 'styles.css'), 'utf8');
    expect(styles).toContain('@media (prefers-reduced-motion: no-preference)');
    expect(styles).toContain('animation: fill-rule 2500ms linear forwards');
    expect(styles).toContain('animation: strike');
    expect(styles).toContain('animation: stamp-down');
    expect(styles).toContain('animation: token-fade 140ms ease-out both');
    expect(styles).toContain('min-height: 24px');
    expect(styles).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*transform: scaleX\(1\)/);
  });

  it('limits transitions to allowed properties and short durations', () => {
    const styles = fs.readFileSync(path.join(SRC, 'styles.css'), 'utf8');
    const declarations = styles.match(/transition:\s*[^;]+;/g) || [];
    const forbidden = /(?:^|[,\s])(?:color|box-shadow|filter|height)\s|\b[1-9]s\b/;
    expect(declarations.filter((declaration) => forbidden.test(declaration))).toEqual([]);
  });

  it('staggers highlight tokens by 20ms', () => {
    const zone = fs.readFileSync(path.join(SRC, 'DictationZone.jsx'), 'utf8');
    expect(zone).toContain('animationDelay: `${index * 20}ms`');
  });
});

describe('copy and typography', () => {
  const SRC = fileURLToPath(new URL('../src', import.meta.url));
  const ROOT = fileURLToPath(new URL('..', import.meta.url));

  it('uses one UPI reference term across every language', () => {
    for (const lang of ['en', 'hi', 'te', 'ta']) {
      expect(STRINGS[lang].stepUtr).toMatch(/UPI|UPI संदर्भ/);
      expect(STRINGS[lang].stepUtr).not.toContain('UTR');
      expect(STRINGS[lang].tipUtr).not.toContain('UTR');
      expect(STRINGS[lang].tipUtr).toMatch(/UPI/);
    }
  });

  it('has no emoji glyphs, double spaces or straight apostrophes in copy', () => {
    for (const table of Object.values(STRINGS)) {
      for (const [key, value] of Object.entries(table)) {
        expect(value, `${key} has a double space`).not.toMatch(/\s{2}/);
        expect(value, `${key} has an emoji glyph`).not.toMatch(/[⚠✓]/);
        expect(value, `${key} has a straight apostrophe`).not.toMatch(/[A-Za-z]'[A-Za-z]/);
      }
    }
  });

  it('uses sentence case for action labels', () => {
    expect(STRINGS.en.firstHour).toBe('First 3 hours');
    expect(STRINGS.en.step1Title).toBe('1. Call 1930 with this script');
    expect(STRINGS.en.generateReports).toBe('Generate my 3 action reports →');
    expect(STRINGS.en.copyBank).toBe('Copy bank message');
    expect(STRINGS.en.copyComplaint).toBe('Copy English complaint');
    expect(STRINGS.en.recoveryWarning).not.toMatch(/[⚠✓]/);
  });

  it('shows the safety notes instead of hiding them in the footer', () => {
    const app = fs.readFileSync(path.join(SRC, 'App.jsx'), 'utf8');
    expect(app).toContain('<p className="frame-note">{t(lang, \'frameNote\')}</p>');
    expect(app).toContain('<p className="fineprint">{t(lang, \'noRecovery\')}</p>');
    expect(app).toContain('<p className="hint">{t(lang, \'cannotFreeze\')}</p>');
    expect(app).not.toContain('className="sr-only">{t(lang, \'noRecovery\')}');
    expect(app).not.toContain('className="fineprint" hidden>');
  });

  it('preloads only two fonts and loads Hindi Devanagari on demand', () => {
    const fonts = fs.readFileSync(path.join(SRC, 'fonts.js'), 'utf8');
    expect(fonts.match(/link\.rel = 'preload'/g)).toHaveLength(1);
    expect(fonts.match(/\['Plus Jakarta Sans 700'|\['Noto Sans 400 Latin'/g)).toHaveLength(2);
    expect(fonts).toContain("import('@fontsource/noto-sans/devanagari-400.css')");
    expect(fonts).toContain("import('@fontsource/noto-sans/devanagari-600.css')");
    expect(fonts).not.toContain('font-display:optional');
  });

  it('ships metric-adjusted fallbacks, one card pad and Hindi line height', () => {
    const styles = fs.readFileSync(path.join(SRC, 'styles.css'), 'utf8');
    expect(styles).toMatch(/font-family: 'Jakarta Fallback'[\s\S]*size-adjust:[\s\S]*ascent-override:/);
    expect(styles).toMatch(/font-family: 'Noto Fallback'[\s\S]*size-adjust:[\s\S]*ascent-override:/);
    expect(styles).toContain("--section-gap: 24px");
    expect(styles).toContain("--card-pad: 20px");
    expect(styles).toContain("[lang='hi']");
    expect(styles).toContain("line-height: 1.75");
    expect(styles).toMatch(/@media \(max-width: 359px\) \{\s*:root \{ --card-pad: 16px; \}/);
  });

  it('does not depend on the removed display fonts', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    expect(pkg.dependencies['@fontsource/teko']).toBeUndefined();
    expect(pkg.dependencies['@fontsource/hind']).toBeUndefined();
  });
});
