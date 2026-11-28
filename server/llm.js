import features from '../src/features.js';
import { mergeLlmPatch } from './llmUtils.js';

const TIMEOUT_MS = 6000;
const DEFAULT_ENDPOINT = 'https://api.openai.com/v1/chat/completions';

export async function augmentWithLLM(result, transcript) {
  if (!features.llm || !process.env.LLM_API_KEY) return result;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  timer.unref?.();

  try {
    const response = await fetch(process.env.LLM_ENDPOINT || DEFAULT_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.LLM_API_KEY}`,
      },
      body: JSON.stringify({
        model: process.env.LLM_MODEL || 'gpt-4o-mini',
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: 'Return JSON only with keys bank, ref, scammer, scamType. Use null when unknown. Do not invent numbers.',
          },
          { role: 'user', content: transcript },
        ],
      }),
      signal: controller.signal,
    });
    if (!response.ok) return result;

    const data = await response.json();
    let payload = data;
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content === 'string') {
      try {
        payload = JSON.parse(content);
      } catch {
        return result;
      }
    }

    const fields = mergeLlmPatch(result.fields, payload, transcript);
    if (fields === result.fields) return result;
    return { ...result, fields, llmAssisted: true };
  } catch {
    return result;
  } finally {
    clearTimeout(timer);
  }
}

export default augmentWithLLM;
