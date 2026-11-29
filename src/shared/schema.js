import { z } from 'zod';

export const SCAM_TYPES = Object.freeze(['kyc', 'digital_arrest', 'investment', 'collect_request', 'other']);
export const FIELD_ORDER = Object.freeze(['amount', 'when', 'bank', 'ref', 'scammer']);

export const timeValueSchema = z.object({
  label: z.string().max(160),
  at: z.string().max(40).nullable(),
});

export const fieldsSchema = z.object({
  amount: z.union([z.number().nonnegative(), z.literal('pending')]).nullable(),
  when: z.union([timeValueSchema, z.literal('pending')]).nullable(),
  bank: z.string().max(160).nullable(),
  ref: z.string().max(80).nullable(),
  scammer: z.string().max(240).nullable(),
  scamType: z.enum(SCAM_TYPES),
});

export const extractRequestSchema = z.object({
  text: z.string().min(1).max(4000),
  now: z.string().datetime().optional(),
});

export const composeRequestSchema = z.object({
  fields: fieldsSchema,
  lang: z.enum(['en', 'hi', 'te', 'ta']).default('en'),
  payments: z.array(z.object({ amount: z.number().nonnegative() })).max(10).default([]),
});

export function emptyFields() {
  return {
    amount: null,
    when: null,
    bank: null,
    ref: null,
    scammer: null,
    scamType: 'other',
  };
}
