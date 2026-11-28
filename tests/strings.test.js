import { describe, expect, it } from 'vitest';
import { enabledLanguages } from '../src/features.js';
import { STRINGS, t } from '../src/shared/strings.js';

describe('UI string coverage', () => {
  it('has every key in every enabled language', () => {
    const keys = Object.keys(STRINGS.en);
    for (const lang of enabledLanguages) {
      const table = STRINGS[lang];
      expect(table, `missing language ${lang}`).toBeDefined();
      for (const key of keys) {
        expect(Object.prototype.hasOwnProperty.call(table, key), `${lang} missing ${key}`).toBe(true);
        expect(typeof table[key]).toBe('string');
        expect(table[key].length).toBeGreaterThan(0);
      }
    }
  });

  it('has no stray keys outside the English source of truth', () => {
    const keys = new Set(Object.keys(STRINGS.en));
    for (const [lang, table] of Object.entries(STRINGS)) {
      for (const key of Object.keys(table)) {
        expect(keys.has(key), `${lang} has stray key ${key}`).toBe(true);
      }
    }
  });

  it('falls back to English for an unknown language', () => {
    expect(t('xx', 'appTitle')).toBe('Pehla Ghanta');
  });

  it('keeps Telugu and Tamil complete even when their chips are flagged off', () => {
    const keys = Object.keys(STRINGS.en);
    expect(Object.keys(STRINGS.te)).toEqual(expect.arrayContaining(keys));
    expect(Object.keys(STRINGS.ta)).toEqual(expect.arrayContaining(keys));
  });
});
