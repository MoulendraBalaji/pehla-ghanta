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

No `.env` file, API key, or build step is needed. Compose builds a multi-stage `node:22-alpine` image with `npm ci`, builds the Vite bundle, and copies only production dependencies plus `src/shared` into a non-root runtime image. UI copy therefore lives in `src/shared/uiStrings.js` (re-exported from `src/uiStrings.js`) so it is present in the container.

### Production locally

```bash
npm run build
npm start                                 # serves dist/ on http://localhost:3000
```

`npm test` runs the vitest suite. Node 20 or newer is required (`engines: >=20`); CI and Docker use Node 22.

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
                   uiStrings.js   docket UI copy (in runtime image)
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

The TELL screen shows a plain **ready** label and a normal `textarea`. Start Flow or the keyboard mic key, dictate in a mix of Hindi and English, then check the words and press Send. Words the engine understood are mirrored as underlined annotations underneath the box; the source of truth is always the editable text.

- **Burst auto-send** is on by default. A long dictated burst (≥8 new characters) starts a 2.5-second progress rule; if the person pauses, the answer submits itself.
- A small edit, deletion, correction, manual **Cancel**, or toggling auto-send off stops the rule. One- and two-character changes never start it.
- **Quiet mode** (on by default) suppresses read-aloud, sound and vibration, and hides the speaker button. It also reads the legacy `whisper` key from older saved cases.
- **Speaker button** in the header speaks only on tap; there is no autoplay path. Opt-in confirmation sound and haptics are gesture-gated and silent under quiet mode.
- The help sheet is lazy-loaded, traps focus and restores focus to its opener on Escape.

---

## The countdown

`Countdown.jsx` owns its own one-second timer, so the rest of the app does **not** re-render every second.

- The interval stops when `document.hidden` is true and restarts/recomputes on `visibilitychange`.
- It sets `document.documentElement.dataset.level` (`calm`, `warn`, `hot`, `critical`) to change the colour of the countdown rule. There is no sound, pulse or heartbeat.
- Teko tabular digits animate a 180 ms tick; the remaining time is a linear rule. Only transform, opacity and rule width animate — no SVG ring.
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

- **Touch:** ≥48 px tap targets, responsive gutters (`clamp(1rem, 3.2vw, 2.5rem)`; 16 px at ≤359 px), 4 px grid (`--s1`…`--s7`), 2 px radius, `env(safe-area-inset-*)` padding.
- **Text:** **A+** cycles 100% → 118% → 136% and persists in `pg.textScale`. Body text is Hind 1.0625 rem / 1.55 (Hindi 1.75 line-height); labels 0.75 rem; reference numbers and report text are IBM Plex Mono 0.875 rem. Headings use Teko with an Indic fallback and `overflow-wrap: break-word` so long Hindi words never push a column sideways.
- **Language:** EN | हिं chips by default; Telugu and Tamil are behind flags and lazy-loaded. `document.documentElement.lang` follows the selected language.
- **Focus:** moving to a new screen focuses its `h1` (`tabIndex=-1`). Only the current question, notices/toasts and the sr-only countdown use live regions. Everything is keyboard reachable with a visible 3 px focus ring.
- **Motion:** one easing curve (`--ease`) and `--d1`…`--d3` (120 / 180 / 280 ms), a 320 ms heading strike and a 2500 ms linear send thread. Hover changes colour only; active controls move 1 px. The directional clipped page turn is the only transform-based transition. No spring, bounce, parallax or glowing status dots. Under `prefers-reduced-motion` every animation and transition is `none` and every final state is restored explicitly.
- **Contrast:** all 15 audited pairs pass AA normal (≥4.5:1); the lowest is `ink-3 / surface-2` at 4.89:1. Colour is never the only signal — states also have words (`waiting`, `saved`, `skipped`, `current`) and numbered stations.
- **Resilience:** `ScreenBoundary` wraps each screen with an “Start over” fallback; browser APIs are feature-detected and wrapped in `try/catch`; blocked `localStorage` falls back to an in-memory store for the session. No horizontal scroll at 320 / 360 / 390 / 430 / 768 / 1024 / 1280 / 1440 px and CLS ≤ 0.02.

---

## Privacy and safety

- Nothing is uploaded by default. Extraction, storage and composition happen on the device.
- `localStorage` is wrapped in `try/catch`; if it is blocked, the app uses an in-memory store and says so in the footer. Saved cases expire after 24 hours. **Clear all** removes the case, payments, acknowledgement number and all preference keys.
- OTP/PIN/CVV/card values are removed before storage, not merely hidden.
- The 1930 acknowledgement number is kept only on this device; the app cannot verify it and warns on suspicious lengths.
- e-Zero FIR is presented as a question for the police station, never as an automatic entitlement. No monetary threshold is asserted.
- The official portal link goes to `cybercrime.gov.in`; the app never asks for portal credentials.
- Server errors return JSON without logging transcripts or extracted field values.
- **Gemini is connectivity-only.** The key is server-side (`GEMINI_API_KEY`), never in the client, source, tests, README, workflows, output or commits. The probe sends only the fixed text `Reply with exactly: OK`, accepts only an `OK` reply, and returns status — never model text or report content. With no key it returns `{"ok":false,"configured":false,"reason":"no_key"}`. All `/api/*` responses are `Cache-Control: no-store`.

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

A `now` field may be supplied in the extract request to make relative times deterministic in tests. `/api/gemini-status` returns `configured`, `ok`, `model` when configured, and — only on failure — a stable `reason`/`status`. It never reflects the model's reply; an answer other than `OK` becomes `unexpected_response`.

Requests are limited to 16 KB; `/api/*` is rate-limited to 60 requests per minute per IP; static assets are not rate-limited. Handlers have an 8-second timeout and `Cache-Control: no-store`. Helmet CSP allows only self-hosted scripts/styles/fonts, inline styles, data images and blob media, and disallows form submissions. Unknown API routes return JSON 404; errors return JSON without logging transcripts or field values.

---

## Design system

**Emergency Dispatch Docket** is a paper-and-ink system built for one urgent job. A numbered case spine and one ruled sheet carry the facts; ink marks actions, a single vermillion signal marks urgency and state, and a muted gold seal marks completed stations. The ground is static — no gradients, no atmosphere, no glass, no elevated cards. See [MASTER.md](MASTER.md) for the full thesis, dials and component rules.

| Token | Value | Role |
| --- | --- | --- |
| `--paper` | `#F4F1E8` | static newsprint ground |
| `--surface`, `--surface-2` | `#FFFDF7`, `#EAE6D9` | one surface per region; inset rows |
| `--ink`, `--ink-2`, `--ink-3` | `#151811`, `#474C40`, `#5F6455` | hierarchy by weight and tone |
| `--rule`, `--rule-strong` | `#C9C4B5`, `#8E8878` | hairline rules and struck headings |
| `--signal`, `--signal-on`, `--signal-wash`, `--seal` | `#C2391E`, `#FFF9F0`, `#FBEDE8`, `#7A5200` | 1930 bar, urgency, completed stations |
| `--spine`, `--gutter`, `--page-max`, `--radius` | `13rem`, `clamp(1rem, 3.2vw, 2.5rem)`, `78rem`, `0.125rem` | shared desktop geometry |
| `--ease`, `--d1`…`--d3` | `cubic-bezier(.2,.7,.2,1)`, `120 / 180 / 280 ms` | all motion |

Self-hosted fonts: **Teko** 500/600/700 for headings, wordmark and clock numerals; **Hind** 400/500/600/700 (Latin + Devanagari) for running text; **IBM Plex Mono** 400/500 for references, stations and tabular values. Faces are declared with `font-display: optional` and preloaded, so a late font cannot shift the sheet. Telugu/Tamil Noto subsets load lazily only when their flag/chip is selected. No external font request, no generic Inter/Space Grotesk look.

Headings are `clamp(2.75rem, 10vw, 4.5rem) / 0.95`, section titles `1.5rem / 1.2`, countdown `clamp(3.5rem, 18vw, 5.25rem) / 0.82`; text is start-aligned and `color-scheme: light` is set. At ≥1024 px the shell becomes a two-column grid: a sticky numbered spine and a sheet with a left rule. Below that width the spine becomes a wrapped ruled strip and every band shares one left edge. No badges, kicker spam, glowing dots, nested cards, glassmorphism or decorative SVG widgets remain.

Contrast audit (`node scripts/contrast.mjs`) — 15/15 pass at ≥4.5:1:

| Pair | Ratio |
| --- | ---: |
| ink / paper | 15.88:1 |
| ink / surface | 17.64:1 |
| ink / surface-2 | 14.37:1 |
| ink-2 / paper | 7.83:1 |
| ink-2 / surface | 8.69:1 |
| ink-3 / paper | 5.40:1 |
| ink-3 / surface | 6.00:1 |
| ink-3 / surface-2 | 4.89:1 |
| paper / ink (primary button) | 15.88:1 |
| paper / signal (call bar) | 4.77:1 |
| signal-on / signal | 5.15:1 |
| signal / paper | 4.77:1 |
| signal / surface | 5.30:1 |
| signal / signal-wash | 4.72:1 |
| ink / signal-wash | 15.70:1 |

No animation library is used: CSS keyframes, a directional clipped page turn and linear progress rules only. The `kill-ai-slop` scan (`node .agents/skills/kill-ai-slop/scripts/scan.mjs src`) reports no signals; mono use is limited to references, stations and tabular values, and real links keep their underline. The genjutsu bundle supplied `paint`, `css-native`, `mobile-principles`, `ui-ux-pro-max` and `design-audit`; `motion-principles` and `tells` were absent from the installed modules, so the motion and slop checks were applied directly from `kill-ai-slop`.

---

## Performance

| Budget | Measured |
| --- | --- |
| Initial JS ≤ 150 kB gzip | **90.31 kB gzip** (282.92 kB raw) |
| Initial CSS ≤ 40 kB gzip | **5.55 kB gzip** main + ≈0.87 kB lazy chunks (25.34 kB raw main) |
| Layout stability | CLS ≤ 0.02 at every tested width, including Hindi first paint |
| Responsive | No horizontal scroll at 320 / 360 / 390 / 430 / 768 / 1024 / 1280 / 1440 px |

`ResultsPanel`, `FillAlong`, `EvidenceChecklist`, `Journey` and `HelpSheet` are `React.lazy` chunks. Design faces are bundled, declared with `font-display: optional` and preloaded at startup, so a late swap cannot move the sheet. There is no typing debounce. `/assets/*` is served immutable for one year; `index.html` is `no-cache, no-store, must-revalidate`.

---

## Verification

```bash
npm test                         # 128 tests across 14 files
npm run build                    # production bundle + gzip sizes
node scripts/contrast.mjs        # 15/15 AA normal pairs
bash scripts/verify.sh           # Docker build/health/extract/compose smoke test
```

`scripts/verify.sh` checks that `/` contains the app title, `data-testid="app-root"` and hashed assets, that `/api/health` is ok, and that `/api/extract` and `/api/compose` work inside the container. It needs Docker; on Windows with WSL bash, put the Docker shim on `PATH` first:

```bash
bash -lc 'export PATH="$HOME/bin:$PATH"; bash scripts/verify.sh'
```

**GitHub Actions** (both last observed green on `d8c779b`; re-run after this redesign push):

- `ci.yml` — `npm ci` → `npm test` → `npm run build` → `bash scripts/verify.sh`.
- `docker-publish.yml` — builds and pushes the image to GHCR on `main` and version tags. The image name is lowercased in a workflow step because GHCR rejects uppercase names.

**Browser matrix** (headless Chrome via CDP, 348/348 checks): en at 320 / 360 / 390 / 430 / 768 / 1024 / 1280 / 1440 px and hi at 360 / 768 / 1280 px, typed Open → Tell → Check → Documents, both demos to Documents, heading focus, `tel:1930` 56 px bar, no horizontal scroll, ≥48 px targets, three receipts with PREPARED stamps, numbered spine, strike and forward/back page turns, focus ink line, no clipped text, aligned sheet/footer/clock edges, print/PDF, 1930-only share, isolated countdown, CLS ≤ 0.02 on a true first paint, burst auto-send and cancel, 136% large-text persistence, quiet mode, reduced motion (all animations `none`), offline after load, keyboard-only navigation, help-sheet focus trap, and zero console errors.

---

## Tested vs not tested

**Tested**
- Clean-clone `docker compose up --build` with no `.env`; root, health, extract and compose passed after every phase.
- 128 vitest cases: engine, dialogue, compose, advice, burst, highlights, fill steps, render-to-string of every screen in en/hi, no-`SpeechRecognition` scan, string parity across en/hi/te/ta, storage preference persistence/clearing, journey acknowledgement warnings, LLM guards, plus 11 real HTTP tests for headers, no-key probe, extract, compose, 404, static shell, probe parsing and rate limiting.
- Production build and gzip budgets; 15/15 contrast pairs; production `npm start` smoke check of root, health, extract, compose and `no_key` status.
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
| `/api/gemini-status` says `unexpected_response` | The probe reached the model but the reply was not `OK`. It is reported as a stable reason; no model text is echoed. |
| No **Read aloud** button visible | Quiet mode is on by default. Tap **Quiet mode** in the header to turn it off. |
| Dictation does not appear | Start Wispr Flow or the keyboard mic key and dictate into the text box; the app has no microphone of its own. Plain typing works identically. |
| App renders “Start over” | A `ScreenBoundary` caught a render error; check the console and use **Start over**. |
| Fonts look different briefly | Fonts are bundled locally, preloaded and use `font-display: optional`; a late font is skipped rather than swapping into a settled layout. There is no external font request. |

---

## Layout

```text
src/
  App.jsx              four-screen shell, flow, auto-send, sounds, persistence
  Countdown.jsx        isolated timer, linear rule, sr-only milestones
  DictationZone.jsx    text box, underlines, chips, send rule, help sheet
  Header.jsx           wordmark, EN/हिं, A+, quiet/speaker toggles
  Rail.jsx             numbered case spine with station states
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
  styles.css           Emergency Dispatch Docket tokens, layout, motion, print CSS
  uiStrings.js         re-export shim for shared UI copy
  shared/
    engine.js          pure extraction + redaction
    dialogue.js        pure reducer
    compose.js         fixed EN/HI output templates
    strings.js         merges all UI strings
    uiStrings.js       docket UI copy (present in Docker runtime)
    schema.js          zod schemas and field order
server/
  app.js               Express, helmet/CSP, no-store API, rate limit, static SPA
  geminiPing.js        server-only strict connectivity probe, no model echo
  index.js             listener and graceful shutdown with idle-close
  llm.js / llmUtils.js legacy optional guarded adapter, exact-run grounding
scripts/
  verify.sh            Docker smoke test
  contrast.mjs         WCAG contrast audit
  gemini-check.mjs     local probe (prints status only)
tests/                 vitest cases, including HTTP-level server.test.js
.github/workflows/     ci.yml and docker-publish.yml
```

`MASTER.md` at the repository root records the visual and interaction thesis, dials, tokens, responsive geometry and module status for the Emergency Dispatch Docket redesign.
