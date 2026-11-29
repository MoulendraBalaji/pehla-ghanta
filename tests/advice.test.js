import { describe, expect, it } from 'vitest';
import { getAdvice } from '../src/advice.js';
import { SCAM_TYPES } from '../src/shared/schema.js';
import { t } from '../src/shared/strings.js';

describe('reality-check advice', () => {
  for (const lang of ['en', 'hi']) {
    it(`has distinct, resolved advice for every scam type in ${lang}`, () => {
      const sentences = new Set();
      for (const scamType of SCAM_TYPES) {
        const advice = getAdvice(scamType, lang);
        expect(advice.sentence.length).toBeGreaterThan(0);
        expect(advice.sentence).not.toMatch(/\{|\}/);
        expect(advice.firstAction).toBe(t(lang, 'firstAction'));
        sentences.add(advice.sentence);
      }
      expect(sentences.size).toBe(SCAM_TYPES.length);
    });
  }

  it('falls back safely for an unknown or missing scam type', () => {
    for (const lang of ['en', 'hi']) {
      expect(getAdvice('unknown', lang)).toEqual(getAdvice('other', lang));
      expect(getAdvice(undefined, lang)).toEqual(getAdvice('other', lang));
    }
  });
});
