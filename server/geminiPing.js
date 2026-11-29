// Server-only Gemini connectivity probe. Never import this from client code.
const TIMEOUT_MS = 8_000;
const DEFAULT_MODEL = 'gemini-2.0-flash';
const ENDPOINT_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const PROMPT = 'Reply with exactly: OK';
const MAX_TEXT_LENGTH = 80;
const EXPECTED_REPLY = /^ok[.!]?$/i;

function currentModel() {
  return process.env.GEMINI_MODEL || DEFAULT_MODEL;
}

function shortText(value) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, MAX_TEXT_LENGTH);
}

// Pure so the response shape can be tested without a key or network. The model's
// own words are never returned to callers — only a boolean and a stable reason.
export function interpretProbe(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  const text = shortText(
    Array.isArray(parts)
      ? parts.map((part) => (typeof part?.text === 'string' ? part.text : '')).join('')
      : '',
  );
  if (!text) return { ok: false, reason: 'empty_response' };
  if (!EXPECTED_REPLY.test(text)) return { ok: false, reason: 'unexpected_response' };
  return { ok: true };
}

export async function checkGemini() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { ok: false, configured: false, reason: 'no_key' };

  const model = currentModel();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  timer.unref?.();

  try {
    const response = await fetch(`${ENDPOINT_BASE}/${model}:generateContent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
      },
      body: JSON.stringify({ contents: [{ parts: [{ text: PROMPT }] }] }),
      signal: controller.signal,
    });

    if (!response.ok) {
      return { ok: false, configured: true, reason: 'http_error', status: response.status };
    }

    let data;
    try {
      data = await response.json();
    } catch {
      return { ok: false, configured: true, reason: 'invalid_response', status: response.status };
    }

    return { configured: true, ...interpretProbe(data) };
  } catch (error) {
    const reason = error?.name === 'AbortError' ? 'timeout' : 'request_failed';
    return { ok: false, configured: true, reason };
  } finally {
    clearTimeout(timer);
  }
}

export function probeStatus(result) {
  const status = {
    configured: result.configured,
    ok: result.ok,
  };
  if (!result.ok && result.reason) status.reason = result.reason;
  if (!result.ok && typeof result.status === 'number') status.status = result.status;
  if (result.configured) status.model = currentModel();
  return status;
}

export function registerGeminiPing(app) {
  app.get('/api/gemini-status', async (_req, res) => {
    return res.json(probeStatus(await checkGemini()));
  });
}

export default checkGemini;
