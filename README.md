# Pehla Ghanta

**Repository:** <https://github.com/MoulendraBalaji/pehla-ghanta>

**Theme: Everyday access for all.** UPI made paying easy for everyone. Pehla Ghanta makes recovering from a scam just as easy: speak what happened and get your report ready in minutes.

**First screen headline (en):** “Scammed just now? Act in the first hour.”
**Hindi:** “अभी ठगे गए? पहला घंटा सबसे ज़रूरी है।”

The app prepares reports; it does not file them, freeze money or promise recovery. The 3-hour clock is a nudge, not a legal deadline.

A mobile-first web app for someone who has just lost money to an online scam in India. The person dictates into a **normal text box** (Wispr Flow or the keyboard mic key); the app extracts the facts locally, asks only for what is missing, and produces ready-to-copy texts for 1930, the bank, and the cybercrime portal. **There is no in-app speech recognition anywhere in `src/`** — the app never opens a microphone or listens on its own. Read-aloud happens only when the person taps the small speaker button.

The core flow works **without an account, without `.env`, without a key, and without the server**. After the first load it works offline.

---

## Contents

- [Run it](#run-it)
- [The victim journey](#the-victim-journey)
- [Architecture](#architecture)
- [What the engine understands](#what-the-engine-understands)
- [Dialogue state machine](#dialogue-state-machine)
- [The three output texts](#the-three-output-texts)
- [Dictation and auto-send](#dictation-and-auto-send)
- [The countdown](#the-countdown)
- [After the receipts](#after-the-receipts)
- [Accessibility and fallbacks](#accessibility-and-fallbacks)
- [Privacy and safety](#privacy-and-safety)
- [Flags](#flags)
- [Environment variables](#environment-variables)
- [API](#api)
- [Design system](#design-system)
- [Performance](#performance)
- [Verification](#verification)
- [Tested vs not tested](#tested-vs-not-tested)
- [Troubleshooting](#troubleshooting)
- [Layout](#layout)

---

## Run it

### Development (live, hot-reloaded)

```bash
npm ci
npm run dev -- --port 5000 --strictPort   # http://localhost:5000
```

Plain `npm run dev` uses Vite's default port `5173`. The dev server serves the same shared engine as production; there is no separate mock mode.

### Docker (the supported one-command path)

```bash
docker compose up --build                 # http://localhost:3000
docker compose down
```

No `.env` file, API key, or build step is needed. Compose builds a multi-stage `node:20-alpine` image with `npm ci`, builds the Vite bundle, and copies only production dependencies plus `src/shared` into a non-root runtime image. UI copy therefore lives in `src/shared/uiStrings.js` (re-exported from `src/uiStrings.js`) so it is present in the container.

### Production locally

```bash
npm run build
npm start                                 # serves dist/ on http://localhost:3000
```

`npm test` runs the vitest suite. Node 20 is required (`engines: >=20 <21`).

---

## The victim journey

Four screens, each with a stable `data-testid`:

| Phase | Test id | What happens |
| --- | --- | --- |
| OPEN | `screen-open` | Headline, product frame, **Start my case**, two typed demos, 3-step explainer |
| TELL | `screen-tell` | One question at a time, dictation box, understood-word highlights, quick chips, Skip / “I don't know” |
| CHECK | `screen-check` | Editable case slip, extra payments, “Stop now” advice, **Make my documents** |
| DOCUMENTS | `screen-documents` | Three receipts, fill-along, evidence checklist, journey timeline, print / PDF |

```text
Dictate or type into the text box
   ↓
Extract facts locally (amount, time, bank/app, reference, scammer)
   ↓
Ask only for missing fields, one at a time
   ↓
Read back a short case slip; offer edits and extra payments
   ↓
Show three copyable texts: 1930 call, bank freeze, portal complaint
   ↓
Fill along with the portal, keep evidence, track the journey
```

**Example opening:** “Mera HDFC bank ka account KYC ke liye block ho gaya tha. Ek aadmi ne 1,200 rupees ka collect request bheja. Maine 20 minutes pehle PhonePe se payment ki. UPI ref 412345678901 tha.”

From that one utterance the app fills amount, time, bank, app, scam type and reference, then asks only for the scammer's UPI ID or phone number. If the victim does not know it, they tap **Skip** / **I don't know** and the generated texts say `pending` / `लंबित` instead of inventing a value.

Two demos on the welcome screen (Hinglish KYC story and English collect-request story) type themselves into the box and run through the identical engine as real input.

---

## Architecture

```text
Browser                         Server (optional for core flow)
───────                         ─────────────────────────────────
React 18 UI                     Express 4 + helmet + compression
  ├─ App.jsx (four-screen shell)  ├─ GET  /api/health
  ├─ Countdown.jsx (own timer)    ├─ GET  /api/gemini-status
  ├─ DictationZone.jsx            ├─ POST /api/extract  → same engine
  ├─ Header / Rail / ScreenBoundary└ POST /api/compose  → same templates
  ├─ speech.js (copy + tap-to-speak only)
  ├─ ResultsPanel / FillAlong / EvidenceChecklist / Journey (lazy)
  └─ storage.js / storagePrefs.js
               └── src/shared/ ────┘
                   engine.js      pure extraction + redaction
                   dialogue.js    pure reducer
                   compose.js     fixed EN/HI templates
                   schema.js      zod schemas + field order
                   strings.js     all UI strings
                   uiStrings.js   Signal on Night copy (in runtime image)
```

The shared modules are free of React, DOM and network calls, so the same code runs in the browser, in the API handlers and under vitest without mocks. `App.jsx` calls `extractFacts()` directly on submit; if the server is stopped the whole intake and results flow still works. The API exists for integrations and the Docker smoke test, not as a UI dependency.

`speech.js` contains **output-only** helpers: clipboard copy and `speechSynthesis` read-aloud, both wrapped in feature checks and `try/catch`. No recognition API is imported.

---

## What the engine understands

| Category | Examples | Result |
| --- | --- | --- |
| Indic digits | `२५००`, `২০ মিনিট` | Normalised to ASCII before parsing |
| Amount | `₹2,500`, `Rs. 1200`, `1200 rupees`, `पाँच सौ रुपये`, `do hazaar`, `1.5 lakh`, `2 crore`, `two thousand five hundred` | Numeric amount |
| Time | `40 minutes ago`, `abhi hi hua`, `4:15 pm`, `kal shaam`, Hinglish `pehle` forms | A label plus an ISO timestamp; clock times are treated as IST |
| Reference | `UPI ref 412345678901`, `reference 123456789` | 9–18 digit UPI reference |
| Phone | `scammer number 9876543210`, spaced numbers | 10 digits starting 6–9 |
| UPI ID | `rahul@okhdfcbank`, `fraud007@ybl`, Airtel aliases | Local part plus bank handle |
| Bank/app | `HDFC`, `एसबीआई`, `phonepe`, `gpay`, `paytm` | Canonical display name |
| Scam type | `kyc`, `digital arrest`, `investment / high returns`, `collect request` | One of `kyc`, `digital_arrest`, `investment`, `collect_request`, `other` |

Safety rules in the engine:

1. **Aadhaar ambiguity:** a bare 12-digit number may be a UPI reference, so it is kept. If the word `aadhaar` appears nearby, the number is discarded from all stored fields and the UI shows `aadhaar_ignored`.
2. **Sensitive values:** `OTP`, `PIN`, `CVV`, `सीवीवी` and 16-digit card numbers become `[REDACTED]` *before* storage; the UI shows `sensitive_removed`.
3. Amount parsing ignores time units that look like numbers, so “1200 rupees 20 minutes pehle” yields `1200`, not `20`. Compound amounts and extra payments are summed separately.
4. Spoken skip / yes phrases advance the dialogue; free-text answers longer than six words are never stored. ISO timestamps and disclaimers are never printed inside copyable report texts.

---

## Dialogue state machine

`src/shared/dialogue.js` is a pure reducer with four phases:

| Phase | Meaning |
| --- | --- |
| `GREET` | OPEN: start button and demos |
| `ASK` | TELL: one missing field at a time |
| `CONFIRM` | CHECK: case slip, edits, extra payments, “See results” |
| `RESULTS` | DOCUMENTS: three texts plus the after-care steps |

Field order is fixed: **amount → when → bank → ref → scammer**. `ASK(field)` can jump back to any field from the case slip. `STORY` extracts whatever the speaker volunteered; if the current field is still missing, `skip: true` marks it as `pending` and advances. `RESET` clears the case and restarts the clock.

An optional `ADD_PAYMENT` action keeps up to 10 extra payments and shows a running ₹ total. When the cap is reached the UI stops asking rather than silently dropping data.

---

## The three output texts

`composeAll(fields, lang, payments)` returns:

- **`call1930`** — a short first-person script for the 1930 helpline, including amount, when, bank/app, reference and scammer identifier. Missing values are written as `pending` / `लंबित`.
- **`bankFreeze`** — a message to show the bank or payment app requesting an immediate freeze, without claiming the app itself can freeze money.
- **`portalComplaint`** — a cybercrime.gov.in complaint body that says reporting does **not** guarantee recovery.

English and Hindi templates are fixed strings in `src/shared/compose.js`; no generated or LLM-written text is used in the default flow, so the language cannot drift into unsafe promises. Disclaimers stay outside the copyable text.

Each receipt card has **Copy** (Clipboard API with hidden-textarea fallback), a small **Read Aloud** button (sentence chunks, `voiceschanged` wait, graceful “no voice” notice), and a print / save-as-PDF action using `window.print()`.

---

## Dictation and auto-send

The TELL screen shows a **Wispr Flow ready** pill and a normal `textarea`. Start Flow or the keyboard mic key, dictate in a mix of Hindi and English, then check the words and press Send. Words the engine understood are mirrored as highlights underneath the box; the source of truth is always the editable text.

- **Burst auto-send** is on by default. A long dictated burst (≥8 new characters) starts a 2.5-second ring; if the person pauses, the answer submits itself.
- A small edit, deletion, correction, manual **Cancel**, or toggling auto-send off stops the ring. One- and two-character changes never start it.
- **Quiet mode** (on by default) suppresses read-aloud, sound and vibration, and hides the speaker button. It also reads the legacy `whisper` key from older saved cases.
- **Speaker button** in the header speaks only on tap; there is no autoplay path. Opt-in confirmation sound and haptics are gesture-gated and silent under quiet mode.
- The help sheet is lazy-loaded, traps focus and restores focus to its opener on Escape.

---

## The countdown

`Countdown.jsx` owns its own one-second timer, so the rest of the app does **not** re-render every second.

- The interval stops when `document.hidden` is true and restarts/recomputes on `visibilitychange`.
- It sets `document.documentElement.dataset.level` (`calm`, `warn`, `hot`, `critical`) to drive heartbeat timing: 2.4 s → 1.6 s → 1 s → 0.7 s.
- Teko tabular digits animate a 180 ms tick inside an SVG ring (`stroke-dashoffset`); only transform, opacity and the ring dash animate.
- `role="timer" aria-live="off"` keeps it out of the announcement stream; a separate sr-only region announces at 10, 5 and 1 minute and on expiry.
- When time runs out the digits are replaced with the localized “Report now, it still helps” message. The screen never locks and the case is never discarded.

---

## After the receipts

- **Fill along with the portal** — step-by-step values from the case, showing `pending` / `skipped` states and the extra-payment total, with stable ids persisted in `pg.fillProgress` so progress survives edits. A note warns that portal field names may differ.
- **Evidence to keep** — five reminders (debit SMS, UPI screen, scammer number/call log, chat/link screenshots, bank statement) plus the rule: keep everything, delete nothing, pay nobody to recover the money.
- **Journey timeline** — 1930, bank freeze, acknowledgement, portal complaint, e-Zero FIR as a question for the police, and an official status link. An acknowledgement of the wrong length produces a warning, never a rejection.
- **Print / Save as PDF** — `window.print()` with print CSS that hides controls and keeps only the receipts.
- WhatsApp sharing, when enabled, shares **only the 1930 script**; the full report stays on the page.

---

## Accessibility and fallbacks

- **Touch:** ≥48 px tap targets, 20 px gutters (16 px at ≤359 px), 4 px grid (`--s1`…`--s7`), 24 px cards, 16 px controls, 999 px pills, 4 px receipts, `env(safe-area-inset-*)` padding.
- **Text:** **A+** cycles 100% → 118% → 136% and persists in `pg.textScale`. Body text is Hind 1.0625 rem / 1.55 (Hindi 1.125 rem / 1.75); labels 0.75 rem; receipt text is IBM Plex Mono 0.875 rem.
- **Language:** EN | हिं chips by default; Telugu and Tamil are behind flags and lazy-loaded. `document.documentElement.lang` follows the selected language.
- **Focus:** moving to a new screen focuses its `h1` (`tabIndex=-1`). Only the current question, notices/toasts and the sr-only countdown use live regions. Everything is keyboard reachable with a visible 3 px focus ring.
- **Motion:** `--ease-out`, `--ease-spring` and `--d1`…`--d4`; only transform/opacity plus receipt clip-path and ring dash animate. Under `prefers-reduced-motion` every animation and transition is `none`.
- **Contrast:** all 15 audited pairs pass AA normal (≥4.5:1); the lowest is `signal / night-2` at 5.66:1. Colour is never the only signal — states also have words (`waiting`, `saved`, `skipped`, `current`).
- **Resilience:** `ScreenBoundary` wraps each screen with an “Start over” fallback; browser APIs are feature-detected and wrapped in `try/catch`; blocked `localStorage` falls back to an in-memory store for the session. No horizontal scroll at 360 / 390 / 430 / 1280 px and CLS ≤ 0.02.

---

## Privacy and safety

- Nothing is uploaded by default. Extraction, storage and composition happen on the device.
- `localStorage` is wrapped in `try/catch`; if it is blocked, the app uses an in-memory store and says so in the footer. Saved cases expire after 24 hours. **Clear all** removes the case, payments, acknowledgement number and all preference keys.
- OTP/PIN/CVV/card values are removed before storage, not merely hidden.
- The 1930 acknowledgement number is kept only on this device; the app cannot verify it and warns on suspicious lengths.
- e-Zero FIR is presented as a question for the police station, never as an automatic entitlement. No monetary threshold is asserted.
- The official portal link goes to `cybercrime.gov.in`; the app never asks for portal credentials.
- Server errors return JSON without logging transcripts or extracted field values.
- **Gemini is connectivity-only.** The key is server-side (`GEMINI_API_KEY`), never in the client, source, tests, README, workflows, output or commits. The probe sends only the fixed text `Reply with exactly: OK` and returns status, never report content. With no key it returns `{"ok":false,"configured":false,"reason":"no_key"}`.

The app is a helper for **reporting**, not a recovery tool, legal service, or bank interface.

---

## Flags

Optional capabilities live in `src/features.js`. Overrides are read from the query string first, then `localStorage.pg.flags`, then defaults:

```text
http://localhost:5000/?flags=quietMode:0,journey:1,whatsapp:0
```

```js
localStorage.setItem('pg.flags', JSON.stringify({ telugu: true, quietMode: false }));
```

| Flag | Default | Effect |
| --- | --- | --- |
| `quietMode` | on | Enables the quiet toggle and tap-to-speak control |
| `multiPayment` | on | Add up to 10 payments with a running total |
| `journey` | on | Case journey timeline and acknowledgement guidance |
| `whatsapp` | on | Share the 1930 script only |
| `telugu` | off | Telugu chip and lazy font (`// NEEDS NATIVE REVIEW`) |
| `tamil` | off | Tamil chip and lazy font (`// NEEDS NATIVE REVIEW`) |
| `llm` | off | Footer note for the legacy optional adapter |
| `design`, `factFlight`, `sunWipe`, `bellTone`, `metrics` | mixed | Retained from earlier phases; the four-screen flow does not currently call these helpers |

Unknown flag names are ignored. No flag is required for the core intake flow.

---

## Environment variables

All are optional; the app starts with none. The server reads **process environment directly** (it does not parse `.env` itself); `.env.example` is a template for values you export or pass to a container.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | Server listen port; Compose publishes host `3000` to container `3000`. |
| `GEMINI_API_KEY` | empty | Enables the server-only connectivity probe. No key means no network call. |
| `GEMINI_MODEL` | `gemini-2.0-flash` | Model used by the probe. |
| `LLM_API_KEY` | empty | Legacy optional server-side adapter for `bank`, `ref`, `scammer`, `scamType`; off by default. |
| `LLM_ENDPOINT` | OpenAI chat completions | OpenAI-compatible endpoint for that adapter. |
| `LLM_MODEL` | `gpt-4o-mini` | Model name for that adapter. |

The legacy adapter has a 6-second timeout, accepts only a strict zod patch, refuses digit runs absent from the transcript, never fills `amount` or `when`, never overwrites an engine-found field, and silently falls back to engine output on failure. It is not used by the UI.

`docker-compose.yml` does not forward keys, so `/api/gemini-status` reports `no_key` under Compose. A fresh clone needs no `.env`.

---

## API

Both POST endpoints are zod-validated and call the same pure engine as the browser.

```bash
curl -s http://localhost:3000/api/health
curl -s http://localhost:3000/api/gemini-status

curl -s -X POST http://localhost:3000/api/extract \
  -H 'Content-Type: application/json' \
  -d '{"text":"1200 rupees 20 minutes pehle PhonePe se gaye. OTP 998877 tha. ref 412345678901"}'

curl -s -X POST http://localhost:3000/api/compose \
  -H 'Content-Type: application/json' \
  -d '{"fields":{"amount":1200,"when":{"label":"20 minutes ago","at":null},"bank":"PhonePe","ref":"412345678901","scammer":null,"scamType":"collect_request"},"lang":"en","payments":[]}'
```

Representative extract response:

```json
{
  "ok": true,
  "fields": {
    "amount": 1200,
    "when": { "label": "20 minutes ago", "at": "2026-01-15T11:40:00.000Z" },
    "bank": "PhonePe",
    "ref": "412345678901",
    "scammer": null,
    "scamType": "collect_request"
  },
  "warnings": ["sensitive_removed"],
  "redacted": true
}
```

A `now` field may be supplied in the extract request to make relative times deterministic in tests. `/api/gemini-status` returns `configured`, `ok`, and — only on failure — a `reason`/`status`; on success it returns the short probe `text` and model.

Requests are limited to 16 KB; `/api/*` is rate-limited to 60 requests per minute per IP; static assets are not rate-limited. Handlers have an 8-second timeout. Helmet CSP allows only self-hosted scripts/styles/fonts, inline styles, data images and blob media. Unknown API routes return JSON 404; errors return JSON without logging transcripts or field values.

---

## Design system

**Signal on Night** is a dark, high-contrast system: a near-black field, an amber primary action, a signal-red emergency bar and mint success/status accents.

| Token | Value |
| --- | --- |
| `--night`, `--night-2`, `--night-3` | `#0B0E14`, `#141926`, `#1D2433` |
| `--line` | `#2A3347` |
| `--text`, `--muted` | `#F5F2EA`, `#A8B0C3` |
| `--amber`, `--amber-ink` | `#FFB43B`, `#1A1204` |
| `--signal`, `--mint` | `#FF5A3C`, `#46E0A0` |
| `--paper`, `--paper-ink` | `#F4EFE4`, `#14171F` |

Self-hosted fonts: **Teko** 500/600/700 for display and countdown numerals, **Hind** 400/500/600/700 (Latin + Devanagari) for body, **IBM Plex Mono** 400/500 for receipts. Telugu/Tamil Noto subsets load lazily only when their flag/chip is selected. There are no runtime font requests to Google.

Headings are `clamp(2.1rem, 9vw, 2.75rem) / 1.05`, section titles `1.6rem / 1.15`, countdown `clamp(4rem, 22vw, 6rem) / 0.9`, and text is start-aligned (centred only for countdown numerals and empty states). `color-scheme: dark` is set; all sizes are in `rem`.

Contrast audit (`node scripts/contrast.mjs`) — 15/15 pass at ≥4.5:1:

| Pair | Ratio |
| --- | ---: |
| text / night | 17.27:1 |
| text / night-2 | 15.68:1 |
| text / night-3 | 13.88:1 |
| muted / night | 8.89:1 |
| muted / night-2 | 8.07:1 |
| amber / amber-ink (primary button) | 10.46:1 |
| amber / night | 10.89:1 |
| signal / night | 6.24:1 |
| signal / night-2 | 5.66:1 |
| mint / night | 11.43:1 |
| paper / paper-ink | 15.62:1 |
| paper-ink / paper | 15.62:1 |
| paper-ink / signal | 5.78:1 |
| night / paper | 16.85:1 |
| signal / amber-ink | 5.99:1 |

No animation library is used: CSS keyframes, transforms and the SVG ring dash only.

---

## Performance

| Budget | Measured |
| --- | --- |
| Initial JS ≤ 150 kB gzip | **90.04 kB gzip** (282.55 kB raw) |
| Initial CSS ≤ 40 kB gzip | **5.22 kB gzip** main + ≈0.87 kB lazy chunks (22.15 kB raw main) |
| Layout stability | CLS 0 on mobile, ~0.0025 on desktop |
| Responsive | No horizontal scroll at 360 / 390 / 430 / 1280 px |

`ResultsPanel`, `FillAlong`, `EvidenceChecklist`, `Journey` and `HelpSheet` are `React.lazy` chunks. Design fonts are statically imported with `font-display: swap` so there is no late layout shift. There is no typing debounce. `/assets/*` is served immutable for one year; `index.html` is `no-cache, no-store, must-revalidate`.

---

## Verification

```bash
npm test                         # 116 tests across 13 files
npm run build                    # production bundle + gzip sizes
node scripts/contrast.mjs        # 15/15 AA normal pairs
bash scripts/verify.sh           # Docker build/health/extract/compose smoke test
```

`scripts/verify.sh` checks that `/` contains the app title, `data-testid="app-root"` and hashed assets, that `/api/health` is ok, and that `/api/extract` and `/api/compose` work inside the container. It needs Docker; on Windows with WSL bash, put the Docker shim on `PATH` first:

```bash
bash -lc 'export PATH="$HOME/bin:$PATH"; bash scripts/verify.sh'
```

**GitHub Actions** (both green on `15f8fad`):

- `ci.yml` — `npm ci` → `npm test` → `npm run build` → `bash scripts/verify.sh`.
- `docker-publish.yml` — builds and pushes the image to GHCR on `main` and version tags. The image name is lowercased in a workflow step because GHCR rejects uppercase names.

**Browser matrix** (headless Chrome via CDP, 130/130 checks): en and hi at 360 / 390 / 430 / 1280 px, typed Open → Tell → Check → Documents, both demos to Documents, heading focus, `tel:1930` 56 px bar, no horizontal scroll, ≥48 px targets, three receipts, print/PDF, 1930-only share, isolated countdown, CLS ≤ 0.02, burst auto-send and cancel, 136% large-text persistence, quiet mode, reduced motion (all animations `none`), offline after load, keyboard-only navigation, help-sheet focus trap, and zero console errors.

---

## Tested vs not tested

**Tested**
- Clean-clone `docker compose up --build` with no `.env`; root, health, extract and compose passed after every phase.
- 116 vitest cases: engine, dialogue, compose, advice, burst, highlights, fill steps, render-to-string of every screen in en/hi, no-`SpeechRecognition` scan, string parity across en/hi/te/ta, storage preference persistence/clearing, journey acknowledgement warnings and LLM guards.
- Production build and gzip budgets; 15/15 contrast pairs.
- The browser matrix described above, plus GitHub Actions CI and GHCR publish runs.

**Not tested**
- Wispr Flow dictation on a real device (headless Chrome has no dictation keyboard).
- Real 1930 / bank / cybercrime.gov.in / police interactions and real money-freeze outcomes.
- Real speech output on a physical device or through a screen reader.
- Android browsers and native Telugu/Tamil copy review (both stringsets are complete but marked `// NEEDS NATIVE REVIEW`).
- A configured Gemini request (requires a local `GEMINI_API_KEY`); only the no-key path and the guarded adapter logic were exercised.

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `The command 'docker' could not be found in this WSL 2 distro` on Windows | Use the shim described in [Verification](#verification), or run the smoke test from Git Bash. |
| Port `3000` already in use | Run `docker compose down`, or change the host port in `docker-compose.yml`. |
| `/api/gemini-status` says `no_key` | Expected: no key is committed. Export `GEMINI_API_KEY` in the server process for a one-off local probe; Compose does not forward it. |
| No speaker button visible | Quiet mode is on by default. Tap the muted-speaker control in the header to turn it off. |
| Dictation does not appear | Start Wispr Flow or the keyboard mic key and dictate into the text box; the app has no microphone of its own. Plain typing works identically. |
| App renders “Start over” | A `ScreenBoundary` caught a render error; check the console and use **Start over**. |
| Fonts look different briefly | Fonts use `font-display: swap` and are bundled locally; there is no external font request. |

---

## Layout

```text
src/
  App.jsx              four-screen shell, flow, auto-send, sounds, persistence
  Countdown.jsx        isolated timer, ring, sr-only milestones
  DictationZone.jsx    text box, highlights, chips, burst ring, help sheet
  Header.jsx           wordmark, EN/हिं, A+, quiet/speaker toggles
  Rail.jsx             field stamps
  ResultsPanel.jsx     lazy copy/read-aloud/print receipts
  FillAlong.jsx        lazy fill-along with persisted progress
  EvidenceChecklist.jsx lazy evidence reminders
  Journey.jsx          lazy timeline and acknowledgement guidance
  ScreenBoundary.jsx   per-screen error boundary
  ErrorBoundary.jsx    root fallback
  speech.js            copy + tap-only read-aloud (no recognition)
  feedback.js          gesture-gated sound/haptics
  storage.js           localStorage with memory fallback, 24 h expiry
  storagePrefs.js      text scale, quiet, sound, fill progress
  countdown.js         timer helpers
  burst.js             dictation-burst detection
  highlight.js         exact-match word highlights
  fillAlong.js         fill steps and pending values
  advice.js            stop-now advice by scam type
  demo.js              two typed demos
  features.js          flags and enabled languages
  fonts.js             static Teko/Hind/IBM Plex Mono + lazy te/ta
  styles.css           Signal on Night tokens, layout, motion, print CSS
  uiStrings.js         re-export shim for shared UI copy
  shared/
    engine.js          pure extraction + redaction
    dialogue.js        pure reducer
    compose.js         fixed EN/HI output templates
    strings.js         merges all UI strings
    uiStrings.js       Signal on Night copy (present in Docker runtime)
    schema.js          zod schemas and field order
server/
  app.js               Express, helmet, static SPA, API wrappers
  geminiPing.js        server-only connectivity probe
  index.js             listener and graceful shutdown
  llm.js / llmUtils.js legacy optional guarded adapter
scripts/
  verify.sh            Docker smoke test
  contrast.mjs         WCAG contrast audit
  gemini-check.mjs     local probe (prints status only)
tests/                 vitest cases
.github/workflows/     ci.yml and docker-publish.yml
```
