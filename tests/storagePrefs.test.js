import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearPrefs, loadQuiet, loadScale, saveQuiet, saveScale } from '../src/storagePrefs.js';

function stubStorage(seed = {}) {
  const values = new Map(Object.entries(seed));
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key) => (values.has(key) ? values.get(key) : null),
      setItem: (key, value) => values.set(key, String(value)),
      removeItem: (key) => values.delete(key),
    },
  });
  return values;
}

afterEach(() => vi.unstubAllGlobals());

describe('preference persistence', () => {
  it('stores large text and quiet mode in their own keys', () => {
    const values = stubStorage();
    expect(loadScale()).toBe('100');
    expect(loadQuiet()).toBe(null);
    expect(saveScale('136')).toBe(true);
    expect(saveQuiet(true)).toBe(true);
    expect(loadScale()).toBe('136');
    expect(loadQuiet()).toBe(true);
    expect([...values.keys()]).toEqual(['pg.textScale', 'pg.quietMode']);
  });

  it('tolerates legacy and unknown saved values', () => {
    stubStorage({ 'pg.quietMode': 'true', 'pg.textScale': '999' });
    expect(loadQuiet()).toBe(true);
    expect(loadScale()).toBe('100');
    expect(saveScale('900')).toBe(false);
  });

  it('clears both keys together', () => {
    stubStorage({ 'pg.textScale': '118', 'pg.quietMode': '1' });
    clearPrefs();
    expect(loadScale()).toBe('100');
    expect(loadQuiet()).toBe(null);
  });

  it('falls back to memory-only defaults if storage throws', () => {
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => { throw new Error('blocked'); },
        setItem: () => { throw new Error('blocked'); },
        removeItem: () => { throw new Error('blocked'); },
      },
    });
    expect(loadScale()).toBe('100');
    expect(loadQuiet()).toBe(null);
    expect(saveScale('118')).toBe(false);
    expect(saveQuiet(true)).toBe(false);
    expect(() => clearPrefs()).not.toThrow();
  });
});
