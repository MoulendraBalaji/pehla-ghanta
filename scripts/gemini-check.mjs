#!/usr/bin/env node
// Local verification: GEMINI_API_KEY=... node scripts/gemini-check.mjs
import { checkGemini } from '../server/geminiPing.js';

const result = await checkGemini();
process.stdout.write(`${JSON.stringify(result)}\n`);
