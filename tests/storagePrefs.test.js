import { afterEach, describe, expect, it, vi } from 'vitest';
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
} from '../src/storagePrefs.js';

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

  it('persists sound and fill progress in their own keys', () => {
    const values = stubStorage();
    expect(loadSound()).toBe(false);
    expect(loadFillProgress()).toEqual([]);
    expect(saveSound(true)).toBe(true);
    expect(saveFillProgress(['amount', 'amount', 'bank'])).toBe(true);
    expect(loadSound()).toBe(true);
    expect(loadFillProgress()).toEqual(['amount', 'bank']);
    expect([...values.keys()]).toEqual(['pg.sound', 'pg.fillProgress']);
  });

  it('clears every preference key together', () => {
    stubStorage({
      'pg.textScale': '118',
      'pg.quietMode': '1',
      'pg.sound': '1',
      'pg.fillProgress': '["amount"]',
    });
    clearPrefs();
    expect(loadScale()).toBe('100');
    expect(loadQuiet()).toBe(null);
    expect(loadSound()).toBe(false);
    expect(loadFillProgress()).toEqual([]);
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
    expect(loadSound()).toBe(false);
    expect(loadFillProgress()).toEqual([]);
    expect(saveScale('118')).toBe(false);
    expect(saveQuiet(true)).toBe(false);
    expect(saveSound(true)).toBe(false);
    expect(saveFillProgress(['amount'])).toBe(false);
    expect(() => clearPrefs()).not.toThrow();
  });
});
