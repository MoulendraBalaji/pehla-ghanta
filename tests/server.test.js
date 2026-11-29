import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import createApp from '../server/app.js';
import { interpretProbe } from '../server/geminiPing.js';

let server;
let base;

function jsonRequest(path, options) {
  return fetch(`${base}${path}`, options).then(async (res) => ({
    status: res.status,
    headers: res.headers,
    body: await res.json(),
  }));
}

function postJson(path, data) {
  return jsonRequest(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
}

beforeAll(async () => {
  // The no-key path must be deterministic regardless of the developer's shell.
  vi.stubEnv('GEMINI_API_KEY', '');
  server = await new Promise((resolve) => {
    const instance = createApp().listen(0, '127.0.0.1', () => resolve(instance));
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

afterAll(async () => {
  server.closeIdleConnections?.();
  await new Promise((resolve) => server.close(resolve));
  vi.unstubAllEnvs();
});

describe('HTTP surface', () => {
  it('serves health with hardened, non-cacheable headers', async () => {
    const res = await jsonRequest('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', name: 'pehla-ghanta' });
    expect(res.headers.get('cache-control')).toContain('no-store');
    expect(res.headers.get('x-powered-by')).toBeNull();
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('content-security-policy')).toMatch(/form-action 'none'/);
  });

  it('reports the no-key probe without echoing a model or any text', async () => {
    const res = await jsonRequest('/api/gemini-status');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: false, configured: false, reason: 'no_key' });
    expect(res.body).not.toHaveProperty('model');
    expect(res.body).not.toHaveProperty('text');
  });

  it('extracts a reference without a key or a network call', async () => {
    const res = await postJson('/api/extract', {
      text: 'Maine ₹2500 ka UPI payment kiya tha, UPI ref 412345678901',
    });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(JSON.stringify(res.body)).toContain('412345678901');
  });

  it('rejects malformed extraction requests without leaking details', async () => {
    const res = await postJson('/api/extract', { text: '' });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'invalid_request' });
  });

  it('composes the 1930 report script', async () => {
    const res = await postJson('/api/compose', {
      fields: {
        amount: 2500,
        when: { label: '40 minutes ago', at: null },
        bank: 'ICICI Bank',
        ref: '987654321098',
        scammer: 'fraud007@ybl',
        scamType: 'collect_request',
      },
      lang: 'en',
    });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(JSON.stringify(res.body.texts)).toContain('1930');
  });

  it('returns JSON 404 for unknown API routes', async () => {
    const res = await jsonRequest('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'not_found' });
  });

  it('serves the app shell at the root', async () => {
    const res = await fetch(base);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('Pehla Ghanta');
    expect(html).toContain('data-testid="app-root"');
  });
});

describe('Gemini probe parsing', () => {
  const reply = (text) => ({ candidates: [{ content: { parts: [{ text }] } }] });

  it('accepts the exact OK reply and returns no model-controlled text', () => {
    expect(interpretProbe(reply('OK'))).toEqual({ ok: true });
  });

  it('rejects a reply that adds text beyond the probe answer', () => {
    const result = interpretProbe(reply('OK — here is your account summary'));
    expect(result).toEqual({ ok: false, reason: 'unexpected_response' });
    expect(result).not.toHaveProperty('text');
  });

  it('rejects an empty reply', () => {
    expect(interpretProbe({ candidates: [] })).toEqual({ ok: false, reason: 'empty_response' });
  });
});

// Declared last: the limiter is shared module state and stays tripped afterwards.
describe('Rate limiting', () => {
  it('returns 429 once the per-minute budget is spent', async () => {
    let limited = null;
    for (let i = 0; i < 80 && !limited; i += 1) {
      const res = await fetch(`${base}/api/health`);
      if (res.status === 429) limited = await res.json();
    }
    expect(limited).toEqual({ error: 'rate_limited' });
  });
});
