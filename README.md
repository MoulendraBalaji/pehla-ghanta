# Pehla Ghanta

**Repository:** <https://github.com/MoulendraBalaji/pehla-ghanta>

**Theme: everyday access for all.** UPI made paying easy for everyone. Pehla Ghanta makes recovering from a scam just as easy: speak what happened and get your report ready in minutes.

**First screen headline (en):** “Scammed just now? Act in the first hour.”
**Hindi:** “अभी ठगे गए? पहला घंटा सबसे ज़रूरी है।”

The app prepares reports; it does not file them, freeze money or promise recovery. The 3-hour clock is a nudge, not a legal deadline.

A mobile-first web app for someone who has just lost money to an online scam in India. The person dictates into a normal text box (Wispr Flow or the keyboard mic key); the app extracts the facts, asks only for what is missing, and produces ready-to-copy texts for 1930, the bank, and the cybercrime portal. The app never opens a microphone or listens on its own.

It is designed for the first hour after a scam, when stress is high, typing is hard, and the person may not know which details matter. The app does not ask for an OTP, PIN, CVV, or full card number, and it never promises that the money will be recovered.

The core flow works **without an account, without `.env`, and without the server**. The extraction engine is pure JavaScript and runs in the browser; the Express endpoints are thin wrappers used by integrations and smoke tests.

---

## Contents

- [Run it](#run-it)
- [The victim journey](#the-victim-journey)
- [Architecture](#architecture)
- [What the engine understands](#what-the-engine-understands)
- [Dialogue state machine](#dialogue-state-machine)
- [The three output texts](#the-three-output-texts)
- [Input, accessibility, and fallbacks](#input-accessibility-and-fallbacks)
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

### Docker (the supported one-command path)

```bash
docker compose up --build
```

Open <http://localhost:3000>. No `.env` file, API key, or build step is needed. Compose builds a multi-stage `node:20-alpine` image, installs with `npm ci`, builds the Vite bundle, copies only production dependencies and source into a non-root runtime image, and starts the server on `0.0.0.0:3000`.

Stop it with:

```bash
docker compose down
```

### Local development

```bash
npm ci
npm run dev          # http://localhost:5173, Vite HMR
npm test             # 58 vitest cases
npm run build        # writes dist/
npm start            # serves dist/ on http://localhost:3000
```

`npm start` uses Node 20 (`engines: >=20 <21`). In development the client uses the same shared engine as production, so there is no separate mock mode.

---

## The victim journey

```text
Speak or type
   ↓
Extract facts locally (amount, time, bank/app, reference, scammer)
   ↓
Ask only for missing fields, one at a time
   ↓
Read back a short summary; offer edits and extra payments
   ↓
Show three copyable texts: 1930 call, bank freeze, portal complaint
   ↓
Optional journey: acknowledgement, official portal, e-Zero FIR note, refund status
```

**Example opening:** “Mera HDFC bank ka account KYC ke liye block ho gaya tha. Ek aadmi ne 1,200 rupees ka collect request bheja. Maine 20 minutes pehle PhonePe se payment ki. UPI ref 412345678901 tha.”

From that one utterance the app fills amount, time, bank, app, scam type, and reference. It then asks only for the scammer's UPI ID or phone number. If the victim does not know it, they tap **Skip** and the generated texts say `pending` instead of inventing a value.

A 3-hour countdown starts with the first utterance. When it expires the app replaces the timer with **“Report now, it still helps.”** — it never locks the screen or discards the case.

Two typed demos are available on the welcome screen: a Hinglish KYC story and an English collect-request story. They type themselves into the text box and run through the same engine as real input.

---

## Architecture

```text
Browser                         Server (optional for core flow)
───────                         ─────────────────────────────────
React 18 UI                     Express 4 + helmet + compression
  ├─ App.jsx (dialogue shell)     ├─ GET  /api/health
  ├─ speech.js (Web Speech)      ├─ POST /api/extract  → same engine
  ├─ storage.js (localStorage)   ├─ POST /api/compose  → same templates
  ├─ ResultsPanel (lazy)         └─ llm.js (guarded, off by default)
  └─ Journey (lazy)
              └── src/shared/ ────┘
                  engine.js      pure extraction
                  dialogue.js    pure reducer
                  compose.js     fixed EN/HI templates
                  strings.js     all UI strings
                  schema.js      zod schemas + field order
```

The shared modules are intentionally free of React, DOM, and network calls. That is why the same code can run in the browser, inside the API handlers, and under vitest without mocks.

**Local-first by design.** `App.jsx` calls `extractFacts()` directly on submit. If the server is stopped, the whole intake and results flow still works. The API exists for external clients and for the Docker smoke test, not as a dependency of the UI.

---

## What the engine understands

| Category | Examples | Result |
| --- | --- | --- |
| Indic digits | `२५००`, `২০ মিনিট` | Normalised to ASCII before parsing |
| Amount | `₹2,500`, `Rs. 1200`, `1200 rupees`, `पाँच सौ रुपये`, `do hazaar`, `1.5 lakh`, `2 crore`, `two thousand five hundred` | Numeric amount |
| Time | `40 minutes ago`, `abhi hi hua`, `4:15 pm`, `kal shaam` | A label plus an ISO timestamp; clock times are treated as IST |
| Reference | `UPI ref 412345678901`, `reference 123456789` | 9–18 digit UPI reference |
| Phone | `scammer number 9876543210` | 10 digits starting 6–9 |
| UPI ID | `rahul@okhdfcbank`, `fraud007@ybl` | Local part plus bank handle |
| Bank/app | `HDFC`, `एसबीआई`, `phonepe`, `gpay`, `paytm` | Canonical display name |
| Scam type | `kyc`, `digital arrest`, `investment / high returns`, `collect request` | One of `kyc`, `digital_arrest`, `investment`, `collect_request`, `other` |

Two deliberate safety rules live in the engine:

1. **Aadhaar ambiguity:** a bare 12-digit number may be a UPI reference, so it is kept. If the word `aadhaar` appears nearby, the number is discarded from all stored fields and the UI shows `aadhaar_ignored`.
2. **Sensitive values:** `OTP`, `PIN`, `CVV`, `सीवीवी`, and 16-digit card numbers are replaced with `[REDACTED]` *before* the result object is stored or passed to the reducer. The UI shows `sensitive_removed`.

Amount parsing ignores time units that look like numbers, so “1200 rupees 20 minutes pehle” yields `1200`, not `20`.

---

## Dialogue state machine

`src/shared/dialogue.js` is a pure reducer with four phases:

| Phase | Meaning |
| --- | --- |
| `GREET` | Welcome screen with start button and demos |
| `ASK` | One missing field at a time |
| `CONFIRM` | Summary, edits, extra payments, “See results” |
| `RESULTS` | Three texts plus the optional case journey |

Field order is fixed: **amount → when → bank → ref → scammer**. `ASK(field)` can jump back to any field from the summary. `STORY` extracts whatever the speaker volunteered; if the current field is still missing, `skip: true` marks it as the string `pending` and advances. `RESET` clears everything and restarts the 3-hour clock.

An optional `ADD_PAYMENT` action keeps up to 10 extra payments and displays a running ₹ total. When the cap is reached, the UI stops asking instead of silently dropping data.

---

## The three output texts

`composeAll(fields, lang)` returns:

- **`call1930`** — a short first-person script for the 1930 helpline, including the amount, when it happened, the bank/app, the reference, and the scammer identifier. Missing values are written as `pending` / `लंबित`.
- **`bankFreeze`** — a message to show the bank or payment app requesting an immediate freeze of the transaction, without claiming the app itself can freeze it.
- **`portalComplaint`** — a cybercrime.gov.in complaint body that explicitly says reporting does **not** guarantee recovery.

English and Hindi templates are fixed strings in `src/shared/compose.js`. No generated or LLM-written text is used in the default flow, so the language cannot drift into unsafe promises.

Each result card has **Copy** (Clipboard API with hidden-textarea fallback) and **Read Aloud** (sentence chunks, waits for `voiceschanged`, shows a notice when no voice exists).

---

## Input, accessibility, and fallbacks

- **Mic:** feature-detected `webkitSpeechRecognition` / `SpeechRecognition`. On insecure origins, unsupported browsers, or permission denial, the mic is disabled with an explanation and the text box remains fully usable. No permission is requested on page load.
- **Wispr Flow:** the text box is always present and works with any IME or dictation keyboard, including Wispr Flow. A typed submission uses the identical extraction path as speech.
- **Whisper Mode:** lower-confidence speech path with vibration feedback where available, plus a note that the browser may not recognise quiet speech well. Text always works.
- **Read Aloud:** chunks long texts into sentences and skips silent devices gracefully.
- **Touch:** 56 px primary controls, 20 px page margins, 8 px spacing grid, 440 px reading column, and `env(safe-area-inset-*)` padding.
- **Motion:** all animations respect `prefers-reduced-motion`; WAAPI flight, ripples, word-rise, stamps, View Transitions, and the bell tone all no-op when reduced motion is requested.
- **Rendering:** an ErrorBoundary catches React failures and falls back to a plain text mode so the person can still copy the report.

---

## Privacy and safety

- Nothing is uploaded by default. Extraction, storage, and composition happen on the device.
- localStorage is wrapped in `try/catch`; if it is blocked, the app switches to an in-memory store for the session and says so in the footer.
- Saved cases expire after 24 hours. **Clear all** removes the case, payment list, and acknowledgement number.
- OTP/PIN/CVV/card values are removed before storage, not merely hidden in the UI.
- The 1930 acknowledgement number, when the journey flag is on, is kept only on this device. The app cannot verify it and warns if its length is not 14 digits.
- e-Zero FIR is presented as a question for the police station, never as an automatic entitlement. No monetary threshold is asserted.
- The official portal link goes to `cybercrime.gov.in`; the app never asks for portal credentials.
- Server errors are returned as JSON without logging transcripts or extracted field values.

The app is a helper for **reporting**, not a recovery tool, legal service, or bank interface.

---

## Flags

All optional capabilities are flags in `src/features.js`. Defaults:

| Flag | Default | Effect |
| --- | --- | --- |
| `design` | on | Golden Hour Sky, self-hosted Fraunces/Bricolage/Noto fonts, ripples, word-rise, stamps |
| `whisperMode` | on | Whisper Mode toggle and note |
| `multiPayment` | on | Add up to 10 payments with a running total |
| `telugu` | off | Telugu language chip and lazy font (`// NEEDS NATIVE REVIEW`) |
| `tamil` | off | Tamil language chip and lazy font (`// NEEDS NATIVE REVIEW`) |
| `factFlight` | off | WAAPI fact-flight into the summary |
| `sunWipe` | off | View Transition sun-wipe on phase/language changes |
| `journey` | off | Case journey: 1930, bank freeze, 14-digit acknowledgement warning, portal complaint, e-Zero FIR note, official refund/status link |
| `whatsapp` | off | WhatsApp share link for report text |
| `bellTone` | off | Short Web Audio confirmation tone |
| `llm` | off | Enables the optional adapter when a key exists |
| `metrics` | off | Anonymous local counters in `pg.metrics-v1` |

Override per session with a query string:

```text
http://localhost:3000/?flags=design:0,whisper:0,journey:1,whatsapp:1,factFlight:1
```

Or persist overrides in `localStorage` under `pg.flags`, for example:

```js
localStorage.setItem('pg.flags', JSON.stringify({ journey: true, telugu: true }));
```

Precedence is **query string → stored value → default**. An unknown flag name is ignored. No flag is required for the core intake flow; turning `design` off returns the app to the plain cream-card layout.

---

## Environment variables

All are optional. Copy `.env.example` only if you want the guarded LLM experiment.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | Server listen port. Compose publishes host `3000` to container `3000`. |
| `LLM_API_KEY` | empty | Enables the optional server-side adapter. With no key, no network call is made. |
| `LLM_ENDPOINT` | OpenAI chat completions | OpenAI-compatible endpoint. |
| `LLM_MODEL` | `gpt-4o-mini` | Model name for that endpoint. |

The adapter has a 6-second timeout and accepts only a strict zod patch for `bank`, `ref`, `scammer`, and `scamType`. It refuses any proposed digit run that is absent from the transcript, never fills `amount` or `when`, never overwrites a field the engine already found, and silently falls back to engine output on timeout, bad JSON, or an invalid enum.

`docker-compose.yml` passes these through explicitly with `${VAR:-}`; it never uses `env_file`. A fresh clone needs no `.env`.

---

## API

Both endpoints are zod-validated and call the same pure engine as the browser.

```bash
curl -s http://localhost:3000/api/health

curl -s -X POST http://localhost:3000/api/extract \
  -H 'Content-Type: application/json' \
  -d '{"text":"1200 rupees 20 minutes pehle PhonePe se gaye. OTP 998877 tha. ref 412345678901"}'

curl -s -X POST http://localhost:3000/api/compose \
  -H 'Content-Type: application/json' \
  -d '{"fields":{"amount":1200,"when":{"label":"20 minutes ago","at":null},"bank":"PhonePe","ref":"412345678901","scammer":null,"scamType":"collect_request"},"lang":"en"}'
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

A `now` field may be supplied in the extract request to make relative times deterministic in tests.

Requests are limited to 16 KB. `/api/*` is rate-limited to 60 requests per minute per IP; static assets are not rate-limited, so a Lighthouse reload cannot block the app. Handlers have an 8-second timeout. Helmet CSP allows only self-hosted scripts/styles/fonts, inline styles, data images, and blob media. Unknown API routes return JSON 404. Errors return JSON without logging transcripts or field values.

---

## Design system

The optional `design` flag uses a **Golden Hour Sky**: two slowly crossfading gradients (gold and dusk) with an SVG sun travelling along an arc over a three-hour cycle. The intent is calm warmth at a stressful moment, not celebration.

- Self-hosted fonts: Fraunces for headings/numerals, Bricolage Grotesque for body text, Noto Sans Devanagari for Hindi. No Google Fonts request at runtime.
- Telugu and Tamil font chunks load only when their language chip is selected and their flag is enabled.
- Cards are solid cream, not glassmorphic, so text stays legible over the sky.
- The mic shows three staggered ripple rings when speech is recognised.
- The last 40 transcript words rise into place one by one.
- Result cards arrive with a rubber-stamp animation.
- Tokens: `--ink` `#1B2340`, `--saffron` `#E8892B`, `--sage` `#3F7D5C`, `--brick` `#B3402A`, `--cream` `#FBF6EE`.

No animation library is used. Motion is CSS keyframes, Web Animations API, or View Transitions only.

---

## Performance

| Budget | Measured |
| --- | --- |
| Initial JS ≤ 150 kB gzip | 82.09 kB gzip (253.48 kB raw) |
| Initial CSS ≤ 30 kB gzip | 2.18 kB gzip (6.76 kB raw) |
| First render < 2 s on throttled 4G | Lighthouse FCP 1.6 s, LCP 1.7 s |
| Layout stability | CLS 0.006; countdown uses tabular fixed-width digits |

`ResultsPanel` and `Journey` are `React.lazy` chunks (0.78 kB and 0.77 kB gzip). Fonts are `font-display: swap` and load after first paint. `/assets/*` is served with immutable one-year caching; `index.html` is `no-cache, no-store, must-revalidate`. Only transform and opacity are animated.

---

## Verification

```bash
npm test                        # 58 cases
npm run build                   # production bundle
bash scripts/verify.sh          # needs Docker + Git Bash on Windows
```

`scripts/verify.sh` builds from a clean checkout, starts Compose, then checks:

1. `/` contains the app title, `data-testid="app-root"`, and hashed assets.
2. `/api/health` returns `status: ok`.
3. `POST /api/extract` returns `ok: true` and finds reference `412345678901`.
4. `POST /api/compose` returns `ok: true` and includes `1930`.

It then tears the stack down with `docker compose down`. The script was run successfully from a fresh clone with no `.env` after each phase.

**Unit-test coverage:** 36 engine cases, 12 dialogue/compose cases, 4 string-parity cases, 6 LLM-guard cases.

---

## Tested vs not tested

**Tested**
- Clean-clone `docker compose up --build` with no `.env`; root, health, extract, and compose all passed after every phase.
- 58 vitest cases covering digits, amounts, times, IDs, Aadhaar discard, redaction, scam types, banks, dialogue transitions, EN/HI compose, string parity, and LLM patch guards.
- Local production build and bundle-size budgets.
- Lighthouse mobile in headless Chrome with simulated throttling: Performance 0.99, Accessibility 1.00, Best Practices 1.00, SEO 1.00, FCP 1.6 s, LCP 1.7 s, TBT 10 ms, CLS 0.006, `errors-in-console` audit clean.
- Docker healthcheck, non-root runtime, SPA fallback, API error handling, and rate-limit scoping by inspection plus smoke test.

**Not tested**
- Physical phone with real mobile data, real SIM/network conditions, and touch interaction.
- Live Web Speech recognition and Wispr Flow keyboard behaviour on a handset (Chrome headless has no speech service).
- Actual calls to 1930, bank freeze desks, cybercrime.gov.in submission, or police e-Zero FIR eligibility.
- A live LLM request with a real key and endpoint; only the patch guard was unit-tested.
- Native review of Telugu/Tamil strings; both are marked `// NEEDS NATIVE REVIEW` and remain behind flags.

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `The command 'docker' could not be found in this WSL 2 distro` on Windows | Run the smoke test with Git Bash: `& 'C:\Program Files\Git\bin\bash.exe' scripts/verify.sh`, not WSL bash. |
| Port `3000` already in use | Run `docker compose down`, or set a different host port in `docker-compose.yml`. |
| Mic button disabled | The page is not on a secure origin, the browser lacks Web Speech, or permission was denied. The text box is the supported fallback. |
| `EADDRINUSE` on `4173` during local Lighthouse runs | Stop the stale `node server/index.js` process before restarting. |
| Fonts load late | Expected: fonts are post-first-paint with `font-display: swap`; the layout uses system-font fallbacks. |
| App renders plain text | An ErrorBoundary caught a render error; check the browser console and reload. |

---

## Layout

```text
src/
  App.jsx              dialogue shell, mic, storage, countdown, results
  ErrorBoundary.jsx    plain-text fallback
  ResultsPanel.jsx     lazy copy/read-aloud cards
  Journey.jsx          lazy 1930/bank/portal/police journey
  GoldenHourSky.jsx    gradient + SVG sun
  GhantaMic.jsx        ripple mic button
  speech.js            Web Speech wrapper
  storage.js           localStorage with memory fallback, 24 h expiry
  countdown.js         3-hour timer helpers
  hooks.js             lightweight timers
  features.js          flags and enabled languages
  fonts.js             dynamic self-hosted font imports
  factFlight.js        WAAPI fact flight
  viewTransition.js    sun-wipe helper
  bell.js              Web Audio confirmation tone
  metrics.js           anonymous local counters
  demo.js              two typed demos
  shared/
    engine.js          pure extraction + redaction
    dialogue.js        pure reducer
    compose.js         fixed EN/HI output templates
    strings.js         EN/HI/TE/TA UI strings
    schema.js          zod schemas and field order
server/
  app.js               Express, helmet, static SPA, API wrappers
  llm.js               optional guarded adapter
  llmUtils.js          zod patch validation and grounding
tests/                 vitest cases
scripts/verify.sh      Docker smoke test
```
