// Teko/Hind/IBM Plex Mono are the design system. Devanagari subsets are loaded
// explicitly so Hindi never falls back to a mismatched system font.
import '@fontsource/teko/latin-500.css';
import '@fontsource/teko/latin-600.css';
import '@fontsource/teko/latin-700.css';
import '@fontsource/hind/latin-400.css';
import '@fontsource/hind/latin-500.css';
import '@fontsource/hind/latin-600.css';
import '@fontsource/hind/latin-700.css';
import '@fontsource/hind/devanagari-400.css';
import '@fontsource/hind/devanagari-500.css';
import '@fontsource/hind/devanagari-600.css';
import '@fontsource/hind/devanagari-700.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';

// Fontsource ships font-display: swap. On the wide docket the display face
// changes the headline's line count when it swaps, which moves the whole sheet.
// Re-declare the same bundled faces with optional display: the custom face wins,
// and a late font never shifts the layout. Cached visits still get the real face.
import teko500 from '@fontsource/teko/files/teko-latin-500-normal.woff2?url';
import teko600 from '@fontsource/teko/files/teko-latin-600-normal.woff2?url';
import teko700 from '@fontsource/teko/files/teko-latin-700-normal.woff2?url';
import hindLatin400 from '@fontsource/hind/files/hind-latin-400-normal.woff2?url';
import hindLatin500 from '@fontsource/hind/files/hind-latin-500-normal.woff2?url';
import hindLatin600 from '@fontsource/hind/files/hind-latin-600-normal.woff2?url';
import hindLatin700 from '@fontsource/hind/files/hind-latin-700-normal.woff2?url';
import hindDev400 from '@fontsource/hind/files/hind-devanagari-400-normal.woff2?url';
import hindDev500 from '@fontsource/hind/files/hind-devanagari-500-normal.woff2?url';
import hindDev600 from '@fontsource/hind/files/hind-devanagari-600-normal.woff2?url';
import hindDev700 from '@fontsource/hind/files/hind-devanagari-700-normal.woff2?url';
import mono400 from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2?url';
import mono500 from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2?url';

const OPTIONAL_FACES = [
  ['Teko', 500, teko500],
  ['Teko', 600, teko600],
  ['Teko', 700, teko700],
  ['Hind', 400, hindLatin400],
  ['Hind', 500, hindLatin500],
  ['Hind', 600, hindLatin600],
  ['Hind', 700, hindLatin700],
  ['Hind', 400, hindDev400],
  ['Hind', 500, hindDev500],
  ['Hind', 600, hindDev600],
  ['Hind', 700, hindDev700],
  ['IBM Plex Mono', 400, mono400],
  ['IBM Plex Mono', 500, mono500],
];

if (typeof document !== 'undefined' && !document.getElementById('pg-optional-fonts')) {
  const style = document.createElement('style');
  style.id = 'pg-optional-fonts';
  style.textContent = OPTIONAL_FACES.map(([family, weight, url]) => (
    `@font-face{font-family:'${family}';font-style:normal;font-display:optional;font-weight:${weight};src:url('${url}') format('woff2');}`
  )).join('');
  document.head.appendChild(style);
}

// Fetch the optional faces before React paints. With font-display: optional a
// face that misses the first paint is skipped for the document, so preloading
// is what keeps the real typeface on screen without a late swap — including
// when the reader opens the app directly in Hindi.
if (typeof document !== 'undefined') {
  for (const [, , url] of OPTIONAL_FACES) {
    if (document.querySelector(`link[rel="preload"][href="${url}"]`)) continue;
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'font';
    link.type = 'font/woff2';
    link.href = url;
    link.crossOrigin = '';
    document.head.appendChild(link);
  }
}

const loaded = new Set();

export async function loadDesignFonts() {
  // Fonts are declared at startup with optional display, so there is no late shift.
  return undefined;
}

export async function loadLanguageFont(lang) {
  try {
    if (lang === 'te' && !loaded.has('te')) {
      loaded.add('te');
      await import('@fontsource/noto-sans-telugu/400.css');
    }
    if (lang === 'ta' && !loaded.has('ta')) {
      loaded.add('ta');
      await import('@fontsource/noto-sans-tamil/400.css');
    }
  } catch {
    // A missing optional language font must never break the app.
  }
}

export default loadLanguageFont;
