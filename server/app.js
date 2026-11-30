import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import compression from 'compression';
import express from 'express';
import helmet from 'helmet';
import { composeAll } from '../src/shared/compose.js';
import { extractFacts } from '../src/shared/engine.js';
import { composeRequestSchema, extractRequestSchema } from '../src/shared/schema.js';
import { augmentWithLLM } from './llm.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const distDir = path.resolve(here, '../dist');
const indexPath = path.join(distDir, 'index.html');

const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 60;
const REQUEST_TIMEOUT_MS = 8_000;
const hits = new Map();

function apiGuard(req, res, next) {
  if (!req.path.startsWith('/api/')) return next();

  // Case text must never be stored by shared caches or intermediaries.
  res.set('Cache-Control', 'no-store');

  const now = Date.now();
  const key = req.ip || 'unknown';
  let entry = hits.get(key);
  if (!entry || now - entry.start >= RATE_WINDOW_MS) {
    entry = { start: now, count: 0 };
    hits.set(key, entry);
  }
  entry.count += 1;
  if (hits.size > 1000) {
    for (const [ip, value] of hits) {
      if (now - value.start >= RATE_WINDOW_MS) hits.delete(ip);
    }
  }
  if (entry.count > RATE_LIMIT) {
    return res.status(429).json({ error: 'rate_limited' });
  }

  const timer = setTimeout(() => {
    if (!res.headersSent) res.status(504).json({ error: 'request_timeout' });
  }, REQUEST_TIMEOUT_MS);
  timer.unref?.();
  const clear = () => clearTimeout(timer);
  res.once('finish', clear);
  res.once('close', clear);
  return next();
}

function errorHandler(err, _req, res, next) {
  if (res.headersSent) return next(err);
  const status = Number.isInteger(err?.status) && err.status < 500 ? err.status : 500;
  // Deliberately no error logging: transcripts and field values must never be written to logs.
  return res.status(status).json({ error: status === 500 ? 'internal_error' : 'bad_request' });
}

function fallbackHtml() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pehla Ghanta</title></head><body>
<div id="root" data-testid="app-root"><main style="font:16px system-ui;padding:24px;background:#FBFAF7;color:#14171A;border-top:4px solid #B3261E">
<h1>Pehla Ghanta</h1><p>The app is starting. Please refresh in a moment.</p></main></div>
</body></html>`;
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          baseUri: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          styleSrcAttr: ["'self'", "'unsafe-inline'"],
          styleSrcElem: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          fontSrc: ["'self'", 'data:'],
          mediaSrc: ["'self'", 'blob:'],
          connectSrc: ["'self'"],
          formAction: ["'none'"],
        },
      },
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: '16kb', strict: true }));
  app.use(apiGuard);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', name: 'pehla-ghanta' });
  });

  app.post('/api/extract', async (req, res, next) => {
    const parsed = extractRequestSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'invalid_request' });
    try {
      const now = parsed.data.now ? new Date(parsed.data.now) : new Date();
      const result = extractFacts(parsed.data.text, { now });
      const augmented = await augmentWithLLM(result, parsed.data.text);
      return res.json({ ok: true, ...augmented });
    } catch (error) {
      return next(error);
    }
  });

  app.post('/api/compose', (req, res) => {
    const parsed = composeRequestSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'invalid_request' });
    return res.json({ ok: true, texts: composeAll(parsed.data.fields, parsed.data.lang, parsed.data.payments) });
  });

  app.use(
    '/assets',
    express.static(path.join(distDir, 'assets'), {
      immutable: true,
      maxAge: '31536000',
      index: false,
      fallthrough: true,
    }),
  );
  app.use(express.static(distDir, { index: false, dotfiles: 'deny', maxAge: 0 }));

  // A missing bundle must not fall through to the SPA shell as HTML.
  app.use('/assets', (_req, res) => {
    res.status(404).type('text/plain').send('Not found');
  });

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'not_found' });
    if (!fs.existsSync(indexPath)) {
      return res
        .set('Cache-Control', 'no-cache, no-store, must-revalidate')
        .type('html')
        .send(fallbackHtml());
    }
    return res.set('Cache-Control', 'no-cache, no-store, must-revalidate').sendFile(indexPath);
  });

  app.use(errorHandler);
  return app;
}

export default createApp;
