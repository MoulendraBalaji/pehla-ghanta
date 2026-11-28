import { describe, expect, it } from 'vitest';
import {
  detectBank,
  detectScamType,
  extractAmount,
  extractFacts,
  extractIds,
  extractTime,
  normalize,
  redact,
} from '../src/shared/engine.js';

const NOW = new Date('2026-01-15T12:00:00.000Z');

describe('normalize', () => {
  it('converts Devanagari digits to ASCII', () => {
    expect(normalize('मुझे २५०० रुपये दिए')).toContain('2500');
  });

  it('converts Bengali digits to ASCII', () => {
    expect(normalize('২০ মিনিট')).toBe('20 মিনিট');
  });

  it('collapses whitespace and curly quotes', () => {
    expect(normalize('  “hello”   world  ')).toBe('"hello" world');
  });
});

describe('amount extraction', () => {
  it('reads a rupee symbol amount', () => {
    expect(extractAmount('मैंने ₹2,500 भेजे')).toBe(2500);
  });

  it('reads Rs. and rupees', () => {
    expect(extractAmount('I paid Rs. 1,200 rupees')).toBe(1200);
  });

  it('reads number words with hazaar', () => {
    expect(extractAmount('do hazaar rupaye gaye')).toBe(2000);
  });

  it('reads Hindi number words with Devanagari', () => {
    expect(extractAmount('पाँच सौ रुपये')).toBe(500);
  });

  it('reads lakh', () => {
    expect(extractAmount('maine 1.5 lakh rupees lose kiye')).toBe(150000);
  });

  it('reads English multi-word numbers', () => {
    expect(extractAmount('two thousand five hundred rupees')).toBe(2500);
  });

  it('reads crore', () => {
    expect(extractAmount('2 crore ka investment tha')).toBe(20000000);
  });

  it('returns null when no amount is stated', () => {
    expect(extractAmount('kyc verification ke liye call aaya')).toBeNull();
  });
});

describe('time extraction', () => {
  it('reads minutes ago', () => {
    expect(extractTime('40 minutes ago payment hua', NOW)).toEqual({
      label: '40 minutes ago',
      at: '2026-01-15T11:20:00.000Z',
    });
  });

  it('reads abhi / just now', () => {
    expect(extractTime('abhi hi hua', NOW)).toEqual({ label: 'just now', at: NOW.toISOString() });
  });

  it('reads clock time and treats it as IST', () => {
    expect(extractTime('payment 4:15 pm pe hua', NOW)).toEqual({
      label: '4:15 PM IST',
      at: '2026-01-15T10:45:00.000Z',
    });
  });

  it('reads kal as yesterday', () => {
    expect(extractTime('kal shaam', NOW)).toEqual({
      label: 'yesterday',
      at: '2026-01-14T12:00:00.000Z',
    });
  });

  it('does not treat a bare amount as a clock', () => {
    expect(extractTime('2500 rupees', NOW)).toBeNull();
  });
});

describe('identifier extraction', () => {
  it('finds a 12-digit UPI reference', () => {
    expect(extractIds('upi ref 412345678901 tha').ref).toBe('412345678901');
  });

  it('finds a 9-digit reference', () => {
    expect(extractIds('reference 123456789').ref).toBe('123456789');
  });

  it('finds an Indian mobile number starting with 6-9', () => {
    expect(extractIds('scammer number 9876543210 tha').phone).toBe('9876543210');
  });

  it('finds a UPI ID with a bank handle', () => {
    expect(extractIds('UPI ID rahul@okhdfcbank').upiId).toBe('rahul@okhdfcbank');
  });

  it('does not guess Aadhaar, but discards it when spoken nearby', () => {
    const result = extractIds('aadhaar 123456789012 tha');
    expect(result.discardedAadhaar).toBe(true);
    expect(result.ref).toBeNull();
    expect(JSON.stringify(result)).not.toContain('123456789012');
  });

  it('keeps an ambiguous 12-digit number as a reference when no Aadhaar is mentioned', () => {
    const result = extractIds('UPI transaction 123456789012');
    expect(result.ref).toBe('123456789012');
    expect(result.discardedAadhaar).toBe(false);
  });
});

describe('redaction', () => {
  it('redacts an OTP', () => {
    expect(redact('OTP 483921 hai').text).toBe('OTP [REDACTED] hai');
  });

  it('redacts a PIN', () => {
    expect(redact('usne pin 1234 maanga').text).toBe('usne pin [REDACTED] maanga');
  });

  it('redacts a CVV with a Devanagari keyword', () => {
    expect(redact('सीवीवी 567').text).toBe('सीवीवी [REDACTED]');
  });

  it('redacts a 16-digit card number', () => {
    expect(redact('card 4111111111111111').text).toBe('card [REDACTED]');
  });

  it('does not redact a 12-digit reference', () => {
    expect(redact('ref 412345678901').text).toBe('ref 412345678901');
  });
});

describe('scam type and bank', () => {
  it('detects KYC scams', () => {
    expect(detectScamType('account block kyc verification')).toBe('kyc');
  });

  it('detects digital arrest', () => {
    expect(detectScamType('digital arrest police ne call kiya')).toBe('digital_arrest');
  });

  it('detects investment scams', () => {
    expect(detectScamType('high returns investment mutual fund')).toBe('investment');
  });

  it('detects collect requests', () => {
    expect(detectScamType('UPI collect request approve karo')).toBe('collect_request');
  });

  it('returns other for unclear stories', () => {
    expect(detectScamType('kuch pata nahi')).toBe('other');
  });

  it('detects Devanagari bank aliases', () => {
    expect(detectBank('एसबीआई bank se payment hua')).toBe('State Bank of India');
  });

  it('detects payment apps', () => {
    expect(detectBank('phonepe se payment kiya')).toBe('PhonePe');
  });
});

describe('extractFacts integration', () => {
  it('extracts a full Hinglish story and warns about redaction', () => {
    const result = extractFacts(
      'HDFC bank ka kyc block tha. 1200 rupees 20 minutes pehle PhonePe se gaye. OTP 998877 maanga tha. ref 412345678901',
      { now: NOW },
    );
    expect(result.fields.amount).toBe(1200);
    expect(result.fields.bank).toBe('HDFC Bank');
    expect(result.fields.scamType).toBe('kyc');
    expect(result.fields.ref).toBe('412345678901');
    expect(result.warnings).toContain('sensitive_removed');
    expect(JSON.stringify(result.fields)).not.toContain('998877');
  });

  it('warns when an Aadhaar-like number is ignored', () => {
    const result = extractFacts('aadhaar 123456789012 bola tha', { now: NOW });
    expect(result.warnings).toContain('aadhaar_ignored');
    expect(result.fields.ref).toBeNull();
  });
});
