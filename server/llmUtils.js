import { z } from 'zod';
import { normalize } from '../src/shared/engine.js';
import { SCAM_TYPES } from '../src/shared/schema.js';

export const llmPatchSchema = z.object({
  bank: z.string().max(160).nullish(),
  ref: z.string().max(80).nullish(),
  scammer: z.string().max(240).nullish(),
  scamType: z.enum(SCAM_TYPES).nullish(),
}).strict();

const NUMERIC_OR_STRUCTURED = new Set(['amount', 'when']);

function digitRuns(value) {
  return String(value).match(/\d+/g) || [];
}

// Only null, non-numeric fields may be filled, and every digit run proposed by
// the model must already exist in the speaker's transcript.
export function mergeLlmPatch(fields, patch, transcript) {
  const parsed = llmPatchSchema.safeParse(patch);
  if (!parsed.success) return fields;
  const sourceRuns = new Set(digitRuns(normalize(transcript)));
  const next = { ...fields };

  for (const [key, value] of Object.entries(parsed.data)) {
    if (value === null || value === undefined || value === '') continue;
    if (NUMERIC_OR_STRUCTURED.has(key)) continue;
    if (next[key] !== null && next[key] !== undefined && next[key] !== '') continue;
    // A proposed digit run must match a whole run in the transcript, not a
    // substring of a longer number the speaker never quoted in full.
    if (digitRuns(value).some((run) => !sourceRuns.has(run))) continue;
    next[key] = value;
  }
  return next;
}
