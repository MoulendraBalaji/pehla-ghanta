# Pehla Ghanta

**Live web app:** https://pehla-ghanta-ruby.vercel.app

**Theme: Everyday access for all.** UPI made paying easy for everyone. Pehla Ghanta makes recovering from a scam just as easy: speak what happened and get your report ready in minutes.

**First screen headline (en):** “Scammed just now? Speak what happened.”
**Hindi:** “अभी ठगे गए? बताइए क्या हुआ।”

The app prepares reports; it does not file them, freeze money or promise recovery. The 3-hour clock is a nudge, not a legal deadline.

A mobile-first web app for someone who has just lost money to an online scam in India. The person dictates into a **normal text box** (Wispr Flow or the keyboard mic key); the app extracts facts locally, asks only for what is missing, and produces ready-to-copy texts for 1930, the bank, and the cybercrime portal. **There is no in-app speech recognition anywhere in `src/`** — the app never opens a microphone or listens on its own. Read-aloud happens only when the person taps a speaker button.

The core flow works **without an account, without `.env`, without a key, and without the server**. Once loaded, intake and results need no network calls.

---

## Contents

- [Run it](#run-it)
- [Final controlled pass](#final-controlled-pass)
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
- [Verified and not verified](#verified-and-not-verified)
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

No `.env` file, API key, or build step is needed. Compose builds a multi-stage `node:22-alpine` image with `npm ci`, builds the Vite bundle, and copies production dependencies plus the shared modules into a non-root runtime image. UI copy therefore lives in `src/shared/uiStrings.js` (re-exported from `src/uiStrings.js`) so it is present in the container.

### Production locally

```bash
npm run build
npm start                                 # serves dist/ on http://localhost:3000
```

`npm test` runs the vitest suite. Node 20 or newer is required (`engines: >=20`); CI and Docker use Node 22.

---

## Final controlled pass

The last code pass kept the four-screen flow, architecture, branding and palette intact and made only targeted fixes:

- Corrected countdown semantics: `role="timer" aria-live="off"` is on the numeric value only, the section keeps its `aria-label`, the screen-reader milestone region remains, and the sound/reset controls stay visible.
- Replaced blanket `transition: all` rules with explicit `transform`, `box-shadow`, `background-color`, `border-color`, `color` and `filter` transitions. The active minimal layer still suppresses motion.
- Added `env(safe-area-inset-bottom, 0px)` through `--safe-bottom` to the dock spacing and floating call button. Centering, `translateX(-50%)`, responsive labels and `tel:1930` are unchanged.
- Kept all three contextual `tel:1930` actions on the results screen and added an accessible call label to the Journey link.
- Added restrained frosted glass to the top navigation, cards, interactive controls, textarea and floating helpline button. Emergency red remains red.
- Fixed responsive typography and spacing: the compact-phone rule now ends at `384px`, the textarea reserves room for the mic button, and the base body size is 17px.
- Corrected the Help Sheet close action to the existing **Cancel** string and exposed Journey completion state with `aria-pressed`.
- Fixed the read-aloud control so it shows **Stop reading** while speech is active.
- Closed redaction gaps: discarded Aadhaar numbers are scrubbed from `safeText`, the short-answer fallback cannot restore them, spaced OTP/PIN groups are redacted, postal PIN codes are preserved, and spaced OTP digits are not misread as an amount.
- Hardened restored case state: malformed payment entries are dropped before render, the 10-payment cap no longer creates a dead end, and payment totals remain renderable.

This README documents the resulting shipped state. `MASTER.md` is retained for historical design context; `src/minimal.css` is authoritative for the current visual layer.

---

## The victim journey

Four screens, each with a stable `data-testid`:

| Phase | Test id | What happens |
| --- | --- | --- |
| OPEN | `screen-open` | Exact headline, product frame, **Start my case**, typing link, two demos, 3-step explainer |
| TELL | `screen-tell` | One question at a time, dictation box, understood-word highlights in the base layer, quick chips, Skip / “I don't know” |
| CHECK | `screen-check` | Editable case slip, extra payments, “Stop now” advice, **Make my documents** |
| DOCUMENTS | `screen-documents` | Three stamped receipts, fill-along, evidence checklist, Journey timeline, print / PDF |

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

Two demos on the welcome screen (a Hinglish KYC story and an English collect-request story) type themselves into the box and run through the identical engine as real input.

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
                   uiStrings.js   current UI copy (in runtime image)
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

1. **Aadhaar ambiguity:** a bare 12-digit number may be a UPI reference, so it is kept. When an Aadhaar label appears nearby, the number is discarded from all stored fields **and scrubbed from `safeText`**; the UI shows `aadhaar_ignored`. The short-answer fallback cannot restore it.
2. **Sensitive values:** `OTP`, `PIN`, `CVV`, `सीवीवी`, 16-digit card numbers, and spaced secret groups become `[REDACTED]` before storage; the UI shows `sensitive_removed`. Postal PIN phrases such as `pin code 560001` are preserved.
3. Amount parsing ignores time units that look like numbers, so “1200 rupees 20 minutes pehle” yields `1200`, not `20`. Compound amounts and extra payments are summed separately.
4. Spoken skip / yes phrases advance the dialogue; free-text answers longer than six words are never stored. ISO timestamps and disclaimers are never printed inside copyable report texts.
5. Restored payments are normalized: non-object, non-numeric or negative entries are dropped, amounts are coerced to numbers, and the list is capped at 10. A malformed saved case cannot crash the renderer.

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

An optional `ADD_PAYMENT` action keeps up to 10 extra payments and shows a running ₹ total. At the cap the UI shows the cap message and stops asking; it does not leave the person with an unanswered Yes prompt.

---

## The three output texts

`composeAll(fields, lang, payments)` returns:

- **`call1930`** — a short first-person script for the 1930 helpline, including amount, when, bank/app, reference and scammer identifier. Missing values are written as `pending` / `लंबित`.
- **`bankFreeze`** — a message to show the bank or payment app requesting an immediate freeze, without claiming the app itself can freeze money.
- **`portalComplaint`** — a cybercrime.gov.in complaint body that says reporting does **not** guarantee recovery.

Templates are fixed strings in `src/shared/compose.js`; no generated or LLM-written text is used in the default flow, so the language cannot drift into unsafe promises. Disclaimers stay outside the copyable text.

Each receipt card has **Copy** (Clipboard API with hidden-textarea fallback), a small **Read Aloud** button on the 1930 script (which toggles to **Stop reading**), and a print / save-as-PDF action using `window.print()`.

---

## Dictation and auto-send

The TELL screen shows the exact ready label `Wispr Flow + Mic Ready` and a normal `textarea`. Start Flow or the keyboard mic key, dictate in a mix of Hindi and English, then check the words and press **Send Answer**. Understood words are mirrored as underlines in the base stylesheet; the active minimal layer hides that decorative layer. The source of truth is always the editable text.

- **Burst auto-send** is on by default. A long dictated burst (≥8 new characters) starts a 2.5-second send indicator; if the person pauses, the answer submits itself. The decorative rule is hidden in the minimal layer, but the text status and **Cancel** control remain.
- A small edit, deletion, correction, manual **Cancel**, or toggling auto-send off stops the rule. One- and two-character changes never start it.
- **Quiet mode** (on by default) suppresses read-aloud, sound and vibration, and hides the speaker button. It also reads the legacy `whisper` key from older saved cases.
- The question speaker button speaks only on tap, and its label switches to **Stop reading** while speech is active; there is no autoplay path. Opt-in confirmation sound and haptics are gesture-gated and silent under quiet mode.
- The help sheet is lazy-loaded, traps focus, restores focus to its opener on Escape, and uses the existing **Cancel** string for its close action.

---

## The countdown

`Countdown.jsx` owns its own one-second timer, so the rest of the app does **not** re-render every second.

- The interval stops when `document.hidden` is true and restarts/recomputes on `visibilitychange`.
- It sets `document.documentElement.dataset.level` (`calm`, `warn`, `hot`, `critical`) to change the colour of the countdown rule. The full gauge appears at desktop widths; the compact status remains at phone widths.
- The gauge stays teal through the first hour, crosses amber in the second and reaches crimson in the third. The active minimal layer suppresses animation.
- `role="timer" aria-live="off"` is on the numeric value; the section keeps an `aria-label`, so the sound and reset controls are still discoverable. A separate sr-only region (`#countdown-sr`) announces at 10, 5 and 1 minute and on expiry.
- When time runs out the digits are replaced with the localized “Report now, it still helps” message. The screen never locks and the case is never discarded.

---

## After the receipts

- **Fill along with the portal** — step-by-step values from the case, showing `pending` / `skipped` states and the extra-payment total, with stable ids persisted in `pg.fillProgress` so progress survives edits. A note warns that portal field names may differ.
- **Evidence to keep** — five reminders (debit SMS, UPI screen, scammer number/call log, chat/link screenshots, bank statement) plus the rule: keep everything, delete nothing, pay nobody to recover the money.
- **Journey timeline** — 1930, bank freeze, acknowledgement, portal complaint, e-Zero FIR as a question for the police, and an official status link. Completion chips expose `aria-pressed`. An acknowledgement of the wrong length produces a warning, never a rejection. The timeline's `1930` link has an explicit call label.
- **Print / Save as PDF** — `window.print()` with print CSS that hides controls and keeps only the receipts.
- WhatsApp sharing, when enabled, shares **only the 1930 script**; the full report stays on the page.

A fixed `tel:1930` button is available on every screen. It shows the compact number below `640px` and the full helpline label at `640px` and above. On the results screen there are three contextual call actions: the fixed button, the 1930 receipt and the Journey timeline.

---

## Accessibility and fallbacks

- **Touch:** tap targets are at least 44px in the final browser matrix; the minimal layer gives primary actions a 52px minimum height. Gutters respond with `clamp(1rem, 3.2vw, 2.5rem)`, narrowing to 16px on small phones; safe-area padding is wired into the dock.
- **Text:** base body text is 17px / 1.55. **A+** cycles 100% → 118% → 136% and persists in `pg.textScale`; 118% computes to about 20.06px without clipping or horizontal scroll. Headings and buttons use Plus Jakarta Sans, running text uses Noto Sans, and references/tabular values use IBM Plex Mono with optional display and local preload.
- **Language:** EN and हिं chips are enabled by default; `document.documentElement.lang` follows the selected language. The README documents the default experience only.
- **Focus:** moving to a new screen focuses its `h1` (`tabIndex=-1`). Only the current question, notices/toasts and the sr-only countdown use live regions. Everything is keyboard reachable with a visible 3px focus ring.
- **Motion:** the base stylesheet uses explicit property transitions and one easing curve; the active minimal layer sets `animation: none` and `transition: none`, preserving every final state. No spring, bounce, parallax or glowing status dots remain.
- **Contrast:** all 36 audited pairs pass AA normal (≥4.5:1). The lowest daylight pair is `ink-3 / canvas` at 4.55:1. Colour is never the only signal — states also have words (`waiting`, `saved`, `skipped`, `current`) and numbered stations.
- **Resilience:** `ScreenBoundary` wraps each screen with a “Start over” fallback; browser APIs are feature-detected and wrapped in `try/catch`; blocked `localStorage` falls back to an in-memory store for the session. No horizontal scroll or clipped text was observed at 320 / 360 / 375 / 390 / 430 / 640 / 768 / 1024 / 1280 / 1440 / 1920px in portrait or landscape.

---

## Privacy and safety

- Nothing is uploaded by default. Extraction, storage and composition happen on the device.
- `localStorage` is wrapped in `try/catch`; if it is blocked, the app uses an in-memory store and says so in the footer. Saved cases expire after 24 hours. **Clear everything** removes the case, payments, acknowledgement number and all preference keys.
- OTP/PIN/CVV/card values and spaced secret groups are removed before storage, not merely hidden.
- The 1930 acknowledgement number is kept only on this device; the app cannot verify it and warns on suspicious lengths.
- e-Zero FIR is presented as a question for the police station, never as an automatic entitlement. No monetary threshold is asserted.
- The official portal link goes to `cybercrime.gov.in`; the app never asks for portal credentials.
- Server errors return JSON without logging transcripts or extracted field values.
- WhatsApp sharing can include user-entered report details; that is a product tradeoff, not a code defect. The default flow keeps the full report on the page.

**Gemini is connectivity-only.** The key is server-side (`GEMINI_API_KEY`), never in the client, source, tests, README, workflows, output or commits. The probe sends only the fixed text `Reply with exactly: OK`, accepts only an `OK` reply, and returns status — never model text or report content. With no key it returns `{"ok":false,"configured":false,"reason":"no_key"}`. All `/api/*` responses are `Cache-Control: no-store`.

The app is a helper for **reporting**, not a recovery tool, legal service, or bank interface.

---

## Flags

Optional capabilities live in `src/features.js`. Overrides are read from the query string first, then `localStorage.pg.flags`, then defaults:

```text
http://localhost:5000/?flags=quietMode:0,journey:1,whatsapp:0
```

```js
localStorage.setItem('pg.flags', JSON.stringify({ quietMode: false, journey: true }));
```

| Flag | Default | Effect |
| --- | --- | --- |
| `quietMode` | on | Enables the quiet toggle and tap-to-speak control |
| `multiPayment` | on | Add up to 10 payments with a running total |
| `journey` | on | Case journey timeline and acknowledgement guidance |
| `whatsapp` | on | Share the 1930 script only |
| `llm` | off | Footer note for the legacy optional adapter |
| `design`, `factFlight`, `sunWipe`, `bellTone`, `metrics` | mixed | Retained from earlier phases; the minimal layer suppresses decorative motion |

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

`docker-compose.yml` forwards `LLM_API_KEY`, `LLM_ENDPOINT`, and `LLM_MODEL` (defaulting to empty), though not `GEMINI_API_KEY`, so `/api/gemini-status` reports `no_key` under Compose. A fresh clone needs no `.env`.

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

The shipped visual layer is a calm civic-fintech utility: `src/styles.css` defines the base tokens and `src/minimal.css` is loaded last as a small, reversible override. It keeps one centred surface, large readable type, restrained frosted glass and the emergency-red call action. Decorative ambient layers and motion are hidden by the minimal layer.

| Token | Value | Role |
| --- | --- | --- |
| `--canvas` | `#F8FAFC` (minimal: `#FFFFFF`) | Page ground |
| `--surface`, `--surface-2` | `#FFFFFF`, `#F1F5F9` (minimal: translucent) | Cards and inset rows |
| `--ink`, `--ink-2`, `--ink-3` | `#0F172A`, `#475569`, `#64748B` | Text hierarchy |
| `--primary`, `--accent`, `--danger` | `#1E3A8A`, `#0F766E`, `#B91C1C` | Navy, teal and emergency red |
| `--glass-line` | `rgba(255,255,255,0.68)` | Translucent control borders |
| `--radius-card`, `--radius-field`, `--radius-pill` | `16px`, `12px`, `999px` (minimal card/field: `12px`/`10px`) | Shape |
| `--ease-pop`, `--d1`…`--d3` | `cubic-bezier(0.22,1,0.36,1)`, `120 / 180 / 240ms` | Base motion tokens; minimal layer disables motion |

Self-hosted fonts: **Plus Jakarta Sans** 500/600/700/800 for headings, buttons and badges; **Noto Sans** 400/500/600/700 (Latin + Devanagari) for running text; **IBM Plex Mono** 400/500 for references and tabular values. Faces are declared with `font-display: optional` and preloaded, so a late font cannot shift the layout. There is no external font request.

The shell is centred and capped at `480px` on phones, `720px` from `640px` and `1120px` from `1025px` (`1140px` in case view). The topbar is sticky and frosted; the floating helpline button is fixed below the dock area and respects safe-area insets. At `640px` and above it shows the full helpline label; below that it shows `1930`.

Contrast audit (`node scripts/contrast.mjs`) — **36/36 pass** at ≥4.5:1 across daylight and quiet palettes. The lowest pair is `day ink-3 / canvas` at 4.55:1.

The old `kill-ai-slop` scanner is not available in this tree because its directory was removed upstream. The final pass relied on the CDP matrix, static source contracts and the contrast audit instead.

---

## Performance

| Budget | Measured at final commit |
| --- | --- |
| Initial JS ≤ 150 kB gzip | **94.85 kB gzip** (300.56 kB raw) |
| Initial CSS ≤ 40 kB gzip | **8.13 kB gzip** main (39.10 kB raw) + ≈0.87 kB lazy chunks |
| Responsive | No horizontal scroll or clipped text at 11 widths in both orientations |
| Console/network | Zero errors in the final CDP audit |

`ResultsPanel`, `FillAlong`, `EvidenceChecklist`, `Journey` and `HelpSheet` are `React.lazy` chunks. Design faces are bundled, declared with `font-display: optional` and preloaded at startup, so a late swap cannot move the layout. There is no typing debounce. `/assets/*` is served immutable for one year; `index.html` is `no-cache, no-store, must-revalidate`.

---

## Verification

```bash
npm ci                           # install from package-lock.json
npm test                         # 151 tests across 15 files
npm run build                    # production bundle + gzip sizes
node scripts/contrast.mjs        # 36/36 AA normal pairs
git diff --check                 # clean
bash scripts/verify.sh           # Docker build/health/extract/compose smoke test
```

`scripts/verify.sh` checks that `/` contains the app title, `data-testid="app-root"` and hashed assets, that `/api/health` is ok, and that `/api/extract` and `/api/compose` work inside the container. It needs Docker; on Windows with WSL bash, put the Docker shim on `PATH` first:

```bash
bash -lc 'export PATH="$HOME/bin:$PATH"; bash scripts/verify.sh'
```

**GitHub Actions** config:

- `ci.yml` — `npm ci` → `npm test` → `npm run build` → `bash scripts/verify.sh`.
- `docker-publish.yml` — builds and pushes the image to GHCR on `main` and version tags. The image name is lowercased in a workflow step because GHCR rejects uppercase names.

**Final local CDP audit:** 322/322 checks passed after the last code commit. The audit used headless Chrome against the production preview and covered:

- 320, 360, 375, 390, 430, 640, 768, 1024, 1280, 1440 and 1920px in portrait and landscape.
- Exact English headline, centred shell, one muted footer note, no horizontal scroll, no clipped text, and ≥44px tap targets.
- Floating `tel:1930` button with compact/full labels, safe-area bottom wiring, frosted topbar/cards/controls, and stable centering.
- Full four-screen flow at phone and desktop widths, both demos, typing entry, burst auto-send, small-edit cancel, manual cancel and pause completion.
- Timer semantics with both status controls and `#countdown-sr`; help-sheet focus restoration; reset; quiet mode; `A+` persistence; copy feedback; saved and corrupted case state.
- Three stamped results cards and three contextual call links on the results screen.
- Zero console errors and zero network failures.

`npm ci` reported 11 advisories from the existing lockfile. They were not changed during this controlled pass.

---

## Verified and not verified

**Verified in the final pass**

- Clean install from `package-lock.json`; 151 tests; production build; 36 contrast pairs; clean `git diff --check`.
- The static contracts for safe-area wiring, explicit transitions, exact English headline and current UI copy.
- The 322-check CDP matrix above, including all listed widths, both orientations, the enabled default languages, and the complete workflow.
- Aadhaar digits never appear in the rendered UI after a redaction attempt; malformed saved payments do not crash results.

**Not verified / deployment notes**

- Wispr Flow dictation on a real device; headless Chrome has no dictation keyboard.
- Real 1930 / bank / cybercrime.gov.in / police interactions and real money-freeze outcomes.
- Physical speech output, screen-reader announcement order, or a physical notch's safe-area inset; CSS wiring and DOM semantics were verified in headless Chrome.
- Android browsers and a configured Gemini request (only the no-key path and guarded adapter logic were exercised).
- Reverse-proxy behavior behind `trust proxy` and opportunistic in-memory cleanup are deployment-dependent, not confirmed defects in the standalone server.
- The removed slop scanner could not be rerun; static checks and the CDP matrix were used in its place.

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `The command 'docker' could not be found in this WSL 2 distro` on Windows | Use the shim described in [Verification](#verification), or run the smoke test from Git Bash. |
| Port `3000` already in use | Run `docker compose down`, or change the host port in `docker-compose.yml`. |
| `/api/gemini-status` says `no_key` | Expected: no key is committed. Export `GEMINI_API_KEY` in the server process for a one-off local probe; Compose does not forward it. |
| `/api/gemini-status` says `unexpected_response` | The probe reached the model but the reply was not `OK`. It is reported as a stable reason; no model text is echoed. |
| No **Read aloud** button visible | Quiet mode is on by default. Tap **Quiet** in the header to turn it off. |
| Dictation does not appear | Start Wispr Flow or the keyboard mic key and dictate into the text box; the app has no microphone of its own. Plain typing works identically. |
| App renders “Start over” | A `ScreenBoundary` caught a render error; check the console and use **Start over**. |
| Fonts look different briefly | Fonts are bundled locally and use `font-display: optional`; a late font is skipped rather than swapping into a settled layout. There is no external font request. |

---

## Layout

```text
src/
  App.jsx              four-screen shell, flow, auto-send, sounds, persistence
  Countdown.jsx        isolated timer, gauge, sr-only milestones
  DictationZone.jsx    text box, underlines, chips, send status, help sheet
  Header.jsx           wordmark, language chips, A+, quiet toggle
  Rail.jsx             case-status rail with field states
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
  fonts.js             static Plus Jakarta Sans / Noto Sans / IBM Plex Mono
  styles.css           base civic-fintech tokens, layout, transitions, print CSS
  minimal.css          final restrained/frosted visual override
  uiStrings.js         re-export shim for shared UI copy
  shared/
    engine.js          pure extraction + redaction
    dialogue.js        pure reducer with normalized payments
    compose.js         fixed EN/HI output templates
    strings.js         merges all UI strings
    uiStrings.js       current UI copy (present in Docker runtime)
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

`MASTER.md` records the earlier Emergency Dispatch Docket thesis for historical context; the shipped interface is the minimal UI defined by `src/styles.css` plus `src/minimal.css`.
