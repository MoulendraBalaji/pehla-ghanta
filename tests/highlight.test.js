import { describe, expect, it } from 'vitest';
import { highlightSegments } from '../src/highlight.js';

describe('highlightSegments', () => {
  it('concatenates back to the exact input in English', () => {
    const text = 'Paid ₹2,500 20 minutes ago from PhonePe to a@ybl ref 123456789.';
    const segments = highlightSegments(text, {
      amount: 2500,
      when: { label: '20 minutes ago', at: null },
      bank: 'PhonePe',
      ref: '123456789',
      scammer: 'a@ybl',
    });
    expect(segments.map((segment) => segment.text).join('')).toBe(text);
    expect(segments.find((segment) => segment.text === '₹2,500').kind).toBe('amount');
    expect(segments.find((segment) => segment.text === '20 minutes ago').kind).toBe('time');
    expect(segments.find((segment) => segment.text === 'PhonePe').kind).toBe('bank');
    expect(segments.find((segment) => segment.text === 'a@ybl').kind).toBe('contact');
    expect(segments.find((segment) => segment.text === '123456789').kind).toBe('ref');
  });

  it('keeps Devanagari input byte-for-byte intact', () => {
    const text = 'मुझे 2500 रुपये का SMS आया, PhonePe से।';
    const segments = highlightSegments(text, { amount: 2500, bank: 'PhonePe' });
    expect(segments.map((segment) => segment.text).join('')).toBe(text);
    expect(segments.filter((segment) => segment.kind).length).toBeGreaterThan(0);
  });

  it('keeps the longest match when fields overlap', () => {
    const segments = highlightSegments('2,500', { amount: '2,500', ref: '500' });
    expect(segments).toHaveLength(1);
    expect(segments[0]).toEqual({ text: '2,500', kind: 'amount' });
  });

  it('handles empty and unmatched text without losing characters', () => {
    expect(highlightSegments('')).toEqual([]);
    const plain = 'Nothing to mark here.';
    expect(highlightSegments(plain)).toEqual([{ text: plain, kind: null }]);
  });
});
