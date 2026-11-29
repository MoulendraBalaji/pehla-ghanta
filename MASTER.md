# Emergency Dispatch Docket — visual system

Pehla Ghanta is a first-hour scam desk. The interface behaves like a dispatch docket: a numbered case spine, one ruled sheet of facts, and a single vermillion signal for the actions that matter. It is not a dashboard, a medical triage screen, or a newspaper front page.

**Status:** unvalidated headless direction (the brief pre-answered mode, mood, and viewport constraints). Run `paint` with a human at the thesis gate if this direction needs sign-off.

## Visual thesis

Warm newsprint paper (`#F4F1E8`), deep ink (`#151811`), and one vermillion signal (`#C2391E`) on a flat, ungradient ground; ink marks actions, signal marks urgency and state, and a muted gold seal (`#7A5200`) marks completed stations. Teko is the display face for headings, the wordmark, and the clock because its condensed numerals read like a docket stamp; Hind carries running text and Indic scripts; IBM Plex Mono is reserved for references, station numbers, and tabular values. Spacing uses a 4 px base with 16 px rhythm; running text stays within a 52rem measure while the sheet and spine answer one shared grid. Components are sharp-cornered, hairline-ruled, and flat — no elevation, no glass, no tinted status cards.

**First screen:** the open sheet shows the exact headline “Scammed just now? Act in the first hour.” in the display face over a struck rule, the product frame, the start action, two labelled demos, and three numbered stations. At wide frames the sheet sits beside a sticky case spine and a right-aligned clock; at 320 px the same headline, action, and demo row stack inside one gutter with no horizontal scroll. Nothing is invented: the only numbers on screen are the two demo choices and the station count.

## Interaction thesis

Dry, decisive motion in the 120–320 ms range: no spring, no bounce, no parallax, no scroll reveals. Hover only changes a rule or background colour; active controls move 1 px; the page turns forward on progress and back when a case-slip row is edited; the heading rule strikes once on entry; the current spine station ticks into vermillion; the textbox grows an ink line on focus; the auto-send thread fills linearly; a PREPARED stamp lands once on copy. Reduced motion collapses all of it to instant state changes with the final state still visible.

**The one motion:** when a dictated answer crosses the burst threshold, a hairline thread beneath the answer box fills over 2500 ms; before it runs the box shows only the typed text, and cancelling removes the thread. With reduced motion the thread is shown complete immediately, so the pending state remains legible without animation.

**Allowed patterns:** mono reference numbers, numbered stations, hairline rules, paper ground, print-style stamp, tabular numerals, sticky masthead/spine, one signal square in the wordmark, directional clip-path page turn.

**Set aside:** generic emergency red-header cards; clinical government form; hospital triage; newspaper front page. **Kept:** dispatch docket / UPI slip.

## Dials

- `variance: 7` — numbered spine beside a struck, asymmetric sheet; flat but not centred-generic.
- `motion: 6` — directional page turns, strike, focus line, thread, stamp; all short and choreographed.
- `density: 4` — 4 px base, 16 px rhythm, generous but not sparse.

## Tokens

| Group | Values |
| --- | --- |
| Ground | `--paper #F4F1E8`, `--surface #FFFDF7`, `--surface-2 #EAE6D9` |
| Ink | `--ink #151811`, `--ink-2 #474C40`, `--ink-3 #5F6455` |
| Rules | `--rule #C9C4B5`, `--rule-strong #8E8878` |
| Signal | `--signal #C2391E`, `--signal-on #FFF9F0`, `--signal-wash #FBEDE8`, `--seal #7A5200` |
| Type | `--font-display Teko → Hind`, `--font-body Hind → Noto Sans Devanagari`, `--font-mono IBM Plex Mono` |
| Space | `--s1 0.25rem`, `--s2 0.5rem`, `--s3 0.75rem`, `--s4 1rem`, `--s5 1.5rem`, `--s6 2rem`, `--s7 3rem` |
| Geometry | `--gutter clamp(1rem, 3.2vw, 2.5rem)`, `--spine 13rem`, `--page-max 78rem`, `--radius 0.125rem` |
| Motion | `--ease cubic-bezier(0.2, 0.7, 0.2, 1)`, `--d1 120ms`, `--d2 180ms`, `--d3 280ms`; strike 320 ms, thread 2500 ms linear |

Every readable text pair is audited by `scripts/contrast.mjs`; all pairs clear 4.5:1. Signal text is never placed on `--surface-2`, where it would fall below that threshold.

## Responsive geometry

- **320–767 px:** one column. Masthead wraps its controls; spine becomes a wrapped ruled strip; clock stacks; sheet keeps one gutter; all controls are at least 48 px.
- **768–1023 px:** one column with a wider gutter; clock moves to a two-column band; slip rows gain a third edit column.
- **≥1024 px:** `.shell.in-case` becomes a two-column grid — sticky numbered spine at 13 rem, sheet in the remaining track, max 78 rem. The masthead spans both tracks.
- **≥1280 px:** same grid with wider gutters; the sheet keeps a 52rem reading limit for the headline while reports and ruled lists use the full track.

## Component rules

- Buttons are square-cornered, 1 px bordered, and change only colour on hover; primary is ink-on-paper inverted.
- The masthead carries the product name once beside a single signal square; it never repeats the wordmark.
- The help button and status pill are the only rounded marks; no badge rows.
- The case slip, receipts, and checklist are ruled lists inside one surface, never cards inside cards.
- The reality notice is a 4 px signal rule with plain prose, not a tinted box.
- The fixed call bar is signal-on-signal, 56 px tall at base scale, with a mono `1930` separated by a hairline.

## Motion implementation

`.screen-wrap[data-flow]` selects `page-forward` or `page-back`; App compares phase order, so editing a slip turns the sheet back. `.screen-title::after`/`.question::after` run `strike` on mount. `.rail-notch.current .rail-mark` runs `tick-in`. `.input-wrap::after` scales on focus-within. `.send-fill` runs `fill-rule` for 2500 ms. `.result-card.stamped::after` runs `stamp-down`; App passes `stamp` so the mark is visible in the real flow. `prefers-reduced-motion: reduce` disables every animation and transition, and restores each final state explicitly.

Alignment is verified, not assumed: the browser matrix checks that the sheet, footer and timer share one left edge at every width, that station strips align on narrow screens, that the read-aloud control never overlaps a heading, and that no visible text box or label clips its content. The 400 px matrix deliberately waits for the page-turn transform to finish before measuring geometry; measuring mid-turn reports the animation's 16 px offset, not a layout fault.

## Module status

Loaded from the installed genjutsu bundle: `paint`, `css-native`, `mobile-principles`, `ui-ux-pro-max`, `design-audit`. The bundle did not include `motion-principles` or `tells`, and the full-module install command could not complete in this session; the thesis was therefore filtered with `kill-ai-slop` checks directly. No dependency was added for motion.
