import { describe, expect, it } from 'vitest';
import { isDictationBurst } from '../src/burst.js';

describe('dictation burst detection', () => {
  it('ignores empty, one- and two-character edits', () => {
    expect(isDictationBurst('', '')).toBe(false);
    expect(isDictationBurst('', 'a')).toBe(false);
    expect(isDictationBurst('a', 'ab')).toBe(false);
    expect(isDictationBurst('abc', 'abcd')).toBe(false);
  });

  it('ignores short corrections and deletions', () => {
    expect(isDictationBurst('abcdefgh', 'abcdefghi')).toBe(false);
    expect(isDictationBurst('abcdefghij', 'abcdefg')).toBe(false);
    expect(isDictationBurst('abcdefgh', 'abXdefgh')).toBe(false);
  });

  it('detects a pasted or dictated utterance of eight or more new characters', () => {
    expect(isDictationBurst('', 'abcdefgh')).toBe(true);
    expect(isDictationBurst('Paid ', 'Paid 2500 by PhonePe')).toBe(true);
    expect(isDictationBurst('Paid ', 'Paid 2500 b')).toBe(false);
  });
});
