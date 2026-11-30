# Civic Utility UI — visual system

Pehla Ghanta is a calm, high-trust civic utility for scam victims in India. The interface prioritizes clarity, readable typography, restrained glass surfaces, and a single emergency signal.

## Visual thesis

White canvas, slate ink, restrained glass surfaces, and one navy primary action. Emergency red is reserved for the 1930 call dock and urgent actions. Motion is opt-in (`prefers-reduced-motion: no-preference`) and short; reduced motion shows final states immediately.

## Typography

- **Headings / buttons / labels:** Plus Jakarta Sans (700 preloaded for first paint)
- **Body:** Noto Sans (400 Latin preloaded for first paint)
- **Hindi:** Noto Sans Devanagari 400/600 loaded dynamically on Hindi selection; `[lang='hi']` uses Devanagari-first stacks and 1.75 line height
- **Telugu / Tamil:** Noto Sans Telugu/Tamil 400 loaded dynamically on language selection
- **References / tabular values:** IBM Plex Mono 400
- **Fallbacks:** metric-adjusted local fallbacks (`Jakarta Fallback`, `Noto Fallback`, `Mono Fallback`) with `size-adjust` / ascent / descent overrides

## Layout

- 4px spacing base; section gap 24px; card padding 20px (16px below 360px)
- One shared left edge/gutter across header, content, and dock-aligned layout
- Mobile-first; cards and controls keep 44×44 minimum touch targets
- Call dock is fixed, full-width, and the only 1930 tel link

## Surfaces and motion

- Glass/backdrop-filter is limited to containers: `.topbar`, `.call-bar`, `.review-row`, `.result-card`, `.fill-row`, `.journey-step`
- `minimal.css` remains loaded as a compatibility layer; it is not merged into `styles.css` because computed styles differ at 390px
- Animations/transitions are gated behind `@media (prefers-reduced-motion: no-preference)` and limited to opacity/transform/background-color/border-color

## Copy rules

- Sentence case for actions and labels
- Curly apostrophes, no double spaces, no emoji glyphs in UI strings
- One term for UPI reference; no “UTR” in user-facing copy
- Safety notes are visible: app prepares reports, cannot freeze money, no recovery promise
