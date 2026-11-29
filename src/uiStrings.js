// Back-compat re-export. The canonical copy lives under src/shared/ so the
// Docker runtime image (which copies src/shared only) can resolve it.
export { UI_STRINGS } from './shared/uiStrings.js';
export { default } from './shared/uiStrings.js';
