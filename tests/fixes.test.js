import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  aliasIndex,
  collapseDigitGroups,
  detectBank,
  extractAmount,
  extractFacts,
  extractIds,
  extractTime,
  redact,
  word,
} from '../src/shared/engine.js';
import { mergeLlmPatch } from '../server/llmUtils.js';
import {
  createInitialState,
  dialogueReducer,
  isSkipPhrase,
  isYesPhrase,
  SKIP_PHRASES,
  tidy,
  YES_PHRASES,
} from '../src/shared/dialogue.js';
import {
  composeAll,
  composeBankFreeze,
  composeCall,
  composePortalComplaint,
  composeSummary,
} from '../src/shared/compose.js';
import { STRINGS, t } from '../src/shared/strings.js';
import features from '../src/features.js';
import { speakText } from '../src/speech.js';

const NOW = new Date('2026-01-15T12:00:00.000Z');
const emptyFields = {
  amount: null,
  when: null,
  bank: null,
  ref: null,
  scammer: null,
  scamType: 'other',
};
const reportFields = {
  amount: 2500,
  when: { label: '40 minutes ago', at: '2026-01-15T11:20:00.000Z' },
  bank: 'ICICI Bank',
  ref: '123456789',
  scammer: 'a@ybl',
  scamType: 'collect_request',
};

const ask = (current) => ({ ...createInitialState(1000), phase: 'ASK', current });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.doUnmock('react-dom');
  vi.doUnmock('../src/features.js');
  vi.resetModules();
});

describe('Phase 1 extraction fixes', () => {
  it('reads spoken relative times with Unicode-safe phrase boundaries', () => {
    expect(extractTime('Maine 20 minutes pehle payment ki', NOW).label).toBe('20 minutes ago');
    expect(extractTime('2 ghante pehle', NOW).label).toBe('2 hours ago');
    expect(extractTime('3 din pehle', NOW).label).toBe('3 days ago');
    expect(extractTime('मुझे कलेक्ट रिक्वेस्ट आया', NOW)).toBeNull();
    expect(extractTime('कल रात', NOW).label).toBe('yesterday');
  });

  it('exposes the Unicode-aware word helper', () => {
    expect(word(['कल']).test('कल रात')).toBe(true);
    expect(word(['कल']).test('कलेक्ट')).toBe(false);
    expect(aliasIndex('taxis in town', 'axis')).toBe(-1);
    expect(aliasIndex('axis bank', 'axis')).toBe(0);
  });

  it('detects banks without reading UPI handles or word fragments', () => {
    expect(detectBank('rahul@okaxis')).toBeNull();
    expect(detectBank('credit card statement')).toBeNull();
    expect(detectBank('taxis in town')).toBeNull();
    expect(detectBank('Federal Bank')).toBe('Federal Bank');
    expect(detectBank('SBI se payment hua fraud@paytm')).toBe('State Bank of India');
  });

  it('reads compound amounts and Devanagari scales', () => {
    expect(extractAmount('4 lakh 50 thousand rupees')).toBe(450000);
    expect(extractAmount('1 lakh and 20 thousand rupees')).toBe(120000);
    expect(extractAmount('5 हजार रुपये')).toBe(5000);
    expect(extractAmount('maine 1.5 lakh rupees lose kiye')).toBe(150000);
    expect(extractAmount('two thousand five hundred rupees')).toBe(2500);
  });

  it('collapses spoken digit groups into phone numbers and references', () => {
    expect(collapseDigitGroups('+91 98765 43210')).toBe('+919876543210');
    expect(extractIds('+91 98765 43210').phone).toBe('9876543210');
    expect(extractIds('98765 43210').phone).toBe('9876543210');
    expect(extractIds('9 8 7 6 5 4 3 2 1 0').phone).toBe('9876543210');
    expect(extractIds('UPI ref 912345678901').ref).toBe('912345678901');
  });

  it('redacts loose OTPs without eating PIN codes or payment amounts', () => {
    expect(redact('mera otp aaya tha 998877').text).toBe('mera otp aaya tha [REDACTED]');
    expect(extractAmount(redact('mera otp aaya tha 998877').text)).toBeNull();
    expect(redact('pin code 560001').text).toBe('pin code 560001');
    expect(extractAmount('otp maanga aur maine 5000 rupees bheje')).toBe(5000);
    const facts = extractFacts('mera otp aaya tha 998877', { now: NOW });
    expect(facts.safeText).toBe('mera otp aaya tha [REDACTED]');
    expect(facts.fields.amount).toBeNull();
  });
});

describe('Phase 2 LLM guard fix', () => {
  it('checks every digit run in a proposed value', () => {
    const transcript = 'branch 123 and 456';
    expect(mergeLlmPatch(emptyFields, { ref: '123 456' }, transcript).ref).toBe('123 456');
    expect(mergeLlmPatch(emptyFields, { ref: '123 999' }, transcript).ref).toBeNull();
  });
});

describe('Phase 3 dialogue fixes', () => {
  it('exports skip and yes phrase helpers', () => {
    expect(SKIP_PHRASES).toContain('pata nahi');
    expect(YES_PHRASES).toContain('haan');
    expect(tidy('  Saraswat Co-operative Bank... ')).toBe('Saraswat Co-operative Bank');
    expect(isSkipPhrase('Pata nahi')).toBe(true);
    expect(isYesPhrase('हाँ')).toBe(true);
    expect(isYesPhrase('Yes Bank')).toBe(false);
  });

  it('keeps free-text answers the extractor cannot name', () => {
    expect(dialogueReducer(ask('bank'), { type: 'STORY', text: 'Saraswat Co-operative Bank' }).fields.bank)
      .toBe('Saraswat Co-operative Bank');
    expect(dialogueReducer(ask('when'), { type: 'STORY', text: 'morning around eight' }).fields.when)
      .toEqual({ label: 'morning around eight', at: null });
    expect(dialogueReducer(ask('ref'), {
      type: 'STORY',
      text: 'SBIN2611281234',
      facts: { ref: '2611281234' },
    }).fields.ref).toBe('SBIN2611281234');
  });

  it('handles spoken skips, yes confirmations, and OTP secrets safely', () => {
    expect(dialogueReducer(ask('amount'), { type: 'STORY', text: 'pata nahi' }).fields.amount).toBe('pending');
    expect(dialogueReducer({ ...createInitialState(1000), phase: 'CONFIRM', current: null }, {
      type: 'STORY',
      text: 'haan',
    }).phase).toBe('RESULTS');
    const next = dialogueReducer(ask('scammer'), { type: 'STORY', text: 'mera otp aaya tha 998877' });
    expect(next.fields.scammer).toBe('mera otp aaya tha [REDACTED]');
    expect(next.warnings).toContain('sensitive_removed');
  });
});

describe('Phase 4 composition fixes', () => {
  it('threads extra payments through every report text', () => {
    const payments = [{ amount: 500 }];
    const texts = composeAll(reportFields, 'en', payments);
    for (const text of Object.values(texts)) {
      expect(text).toContain('Additional payments: ₹500. Total paid: ₹3,000.');
    }
    expect(composeSummary(reportFields, 'hi', payments)).toContain('अतिरिक्त भुगतान');
    expect(composeCall(reportFields, 'en', payments)).toContain('Additional payments');
    expect(composeBankFreeze(reportFields, 'en', payments)).toContain('Additional payments');
    expect(composePortalComplaint(reportFields, payments)).toContain('Additional payments');
  });

  it('uses a readable time phrase and safer bank/portal wording', () => {
    const texts = composeAll(reportFields, 'en');
    expect(texts.bankFreeze).toContain('was made 40 minutes ago using ICICI Bank');
    expect(texts.bankFreeze.toLowerCase()).toContain('fraudulent');
    expect(texts.portalComplaint.trim().endsWith(
      'Please register this complaint and share an acknowledgement number.',
    )).toBe(true);
    const all = Object.values(texts).join('\n');
    expect(all).not.toMatch(/guarantee|will recover|refund assured|We cannot/i);
  });
});

describe('Phase 5 string fixes', () => {
  it('adds spoken confirmation copy in every language', () => {
    for (const lang of ['en', 'hi', 'te', 'ta']) {
      expect(t(lang, 'sayYes').length).toBeGreaterThan(0);
    }
    expect(STRINGS.te.bankQuestion).toContain('ఉపయోగించారు');
    expect(STRINGS.te.bankQuestion).not.toContain('కలుసుకుంది');
  });
});

describe('Phase 6 UI fixes', () => {
  it('enables the intended feature defaults', () => {
    expect(features.voiceLoop).toBeUndefined();
    expect(features.quietMode).toBe(true);
    expect(features.factFlight).toBe(true);
    expect(features.journey).toBe(true);
    expect(features.whatsapp).toBe(true);
    expect(features.bellTone).toBe(true);
    expect(features.sunWipe).toBe(false);
    expect(features.telugu).toBe(false);
    expect(features.tamil).toBe(false);
    expect(features.llm).toBe(false);
    expect(features.metrics).toBe(false);
  });

  it('attaches read-aloud handlers only to the last utterance', () => {
    const utterances = [];
    class FakeUtterance {
      constructor(text) {
        this.text = text;
        utterances.push(this);
      }
    }
    const speak = vi.fn();
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    vi.stubGlobal('window', {
      speechSynthesis: {
        getVoices: () => [{ lang: 'en-IN' }],
        cancel: vi.fn(),
        speak,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
    });
    const onEnd = vi.fn();
    const stop = speakText('One. Two. Three.', 'en', vi.fn(), onEnd);
    expect(speak).toHaveBeenCalledTimes(3);
    expect(utterances[0].onend).toBeUndefined();
    expect(utterances[1].onend).toBeUndefined();
    expect(utterances[2].onend).toBeTypeOf('function');
    utterances[2].onend();
    expect(onEnd).toHaveBeenCalledOnce();
    stop();
  });

  it('wraps view updates in flushSync during a view transition', async () => {
    const flushSync = vi.fn((update) => update());
    vi.doMock('react-dom', () => ({ flushSync }));
    vi.doMock('../src/features.js', () => ({ default: { sunWipe: true } }));
    vi.stubGlobal('document', {
      startViewTransition: (update) => {
        update();
        return 'transition';
      },
    });
    const { withSunWipe } = await import('../src/viewTransition.js');
    const update = vi.fn();
    expect(withSunWipe(update)).toBe('transition');
    expect(flushSync).toHaveBeenCalledWith(update);
  });
});

describe('Round 2 Phase 1: compose totals and times', () => {
  const fields = { ...reportFields, amount: 1000, scamType: 'other' };
  const extras = [{ amount: 2000 }, { amount: 3000 }];
  const texts = () => composeAll(fields, 'en', extras);

  it('adds the main payment to the extra-payment total', () => {
    for (const text of Object.values(texts())) {
      expect(text).toContain('Additional payments: ₹2,000, ₹3,000. Total paid: ₹6,000.');
    }
    expect(composeSummary(fields, 'hi', extras)).toContain('कुल राशि: ₹6,000।');
    const noMain = composeAll({ ...fields, amount: null }, 'en', extras);
    for (const text of Object.values(noMain)) {
      expect(text).toContain('Additional payments: ₹2,000, ₹3,000.');
      expect(text).not.toContain('Total paid');
    }
  });

  it('never prints a raw ISO timestamp', () => {
    const all = Object.values(texts()).join('\n');
    expect(all).not.toMatch(/T\d{2}:|Z\)/);
    expect(composeCall({ ...fields, when: { label: '20 minutes ago', at: '2026-11-28T09:40:00.000Z' } }, 'en'))
      .toContain('Time of payment: 20 minutes ago (about 3:10 PM IST).');
  });

  it('uses a grammatical article in the English summary', () => {
    expect(composeSummary({ ...emptyFields, scamType: 'other' }, 'en'))
      .toContain('You reported an online scam');
    expect(composeSummary({ ...emptyFields, scamType: 'investment' }, 'en'))
      .toContain('You reported an investment scam');
    expect(composeSummary({ ...emptyFields, scamType: 'collect_request' }, 'en'))
      .toContain('You reported a UPI collect request scam');
  });

  it('formats the bank sentence clause without adding at before relative times', () => {
    const bank = (when) => composeBankFreeze({ ...fields, when }, 'en');
    expect(bank({ label: '4:15 PM IST', at: null })).toContain('was made at 4:15 PM IST using');
    expect(bank({ label: 'just now', at: '2026-11-28T10:45:00.000Z' })).toContain('was made just now using');
    expect(bank({ label: '20 minutes ago', at: '2026-11-28T09:40:00.000Z' }))
      .toContain('was made 20 minutes ago using');
    expect(bank({ label: '20 minutes ago', at: '2026-11-28T09:40:00.000Z' }))
      .not.toContain('at 20 minutes');
    expect(bank(null)).toContain('was made (time: pending) using');
  });
});

describe('Round 2 Phase 3: voice guide', () => {
  it('does not report speech completion after cancel()', () => {
    const utterances = [];
    class FakeUtterance {
      constructor(text) {
        this.text = text;
        utterances.push(this);
      }
    }
    const speak = vi.fn();
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    vi.stubGlobal('window', {
      speechSynthesis: {
        getVoices: () => [{ lang: 'en-IN' }],
        cancel: vi.fn(),
        speak,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
    });
    const onEnd = vi.fn();
    const stop = speakText('One. Two.', 'en', vi.fn(), onEnd);
    stop();
    utterances[1].onend();
    expect(onEnd).not.toHaveBeenCalled();
  });
});

describe('Round 2 Phase 4: dialogue answer limits', () => {
  const ramble = 'mujhe samajh nahi aa raha kya hua usne phone kiya aur maine sab kuch bataya';

  it('skips the ref question on spoken no answers', () => {
    for (const answer of ['no', 'nahi', 'नहीं']) {
      expect(dialogueReducer(ask('ref'), { type: 'STORY', text: answer }).fields.ref).toBe('pending');
    }
  });

  it('treats Haan ji as yes without storing it as a reference', () => {
    expect(isYesPhrase('Haan ji')).toBe(true);
    expect(isYesPhrase('haan ji')).toBe(true);
    expect(dialogueReducer(ask('ref'), { type: 'STORY', text: 'Haan ji' }).fields.ref).toBeNull();
    expect(dialogueReducer({ ...createInitialState(1000), phase: 'CONFIRM', current: null }, {
      type: 'STORY',
      text: 'haan ji',
    }).phase).toBe('RESULTS');
  });

  it('does not store rambles for bank, scammer, or time', () => {
    const complete = {
      amount: 1000,
      when: { label: 'today', at: null },
      bank: 'HDFC Bank',
      ref: '123456789',
      scammer: 'fraud@ybl',
      scamType: 'other',
    };
    for (const field of ['bank', 'scammer', 'when']) {
      const state = {
        ...createInitialState(1000),
        phase: 'ASK',
        current: field,
        fields: { ...complete, [field]: null },
      };
      const next = dialogueReducer(state, { type: 'STORY', text: ramble });
      expect(next.fields[field]).toBeNull();
      expect(next.current).toBe(field);
    }
  });

  it('still stores a short alphanumeric reference', () => {
    expect(dialogueReducer(ask('ref'), { type: 'STORY', text: 'SBIN2611281234' }).fields.ref)
      .toBe('SBIN2611281234');
  });

  it('still extracts named facts from a long answer', () => {
    const next = dialogueReducer(ask('bank'), {
      type: 'STORY',
      text: 'mujhe lagta hai ki payment HDFC Bank se hua tha aur maine bank se baat bhi ki',
    });
    expect(next.fields.bank).toBe('HDFC Bank');
  });
});

describe('Round 2 Phase 5: engine context fixes', () => {
  it('only matches Airtel Payments Bank by its full name', () => {
    expect(detectBank('airtel number se call aaya')).toBeNull();
    expect(detectBank('Airtel Payments Bank')).toBe('Airtel Payments Bank');
  });

  it('keeps PhonePe references distinct from scammer phone numbers', () => {
    const facts = extractFacts('PhonePe se 1000 rupees bheje, ref 412345678901, scammer 9876543210', { now: NOW });
    expect(facts.fields.ref).toBe('412345678901');
    expect(facts.fields.scammer).toBe('9876543210');
  });

  it('localizes relative time labels in Hindi scripts while keeping the portal complaint in English', () => {
    const hiTexts = composeAll({ ...reportFields, when: { label: '20 minutes ago', at: '2026-11-28T09:40:00.000Z' } }, 'hi');
    expect(hiTexts.call1930).toContain('20 मिनट पहले (लगभग 3:10 PM IST)');
    expect(hiTexts.bankFreeze).toContain('20 मिनट पहले');
    expect(hiTexts.summary).toContain('20 मिनट पहले (लगभग 3:10 PM IST)');
    expect(hiTexts.portalComplaint).toContain('20 minutes ago (about 3:10 PM IST)');
  });
});
