// Civic utility type system: Plus Jakarta Sans for headings, buttons and
// badges; Noto Sans (with Indic subsets) for running text; IBM Plex Mono only
// for references and tabular values. Faces are bundled locally.
import '@fontsource/plus-jakarta-sans/latin-500.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/plus-jakarta-sans/latin-800.css';
import '@fontsource/noto-sans/latin-400.css';
import '@fontsource/noto-sans/latin-500.css';
import '@fontsource/noto-sans/latin-600.css';
import '@fontsource/noto-sans/latin-700.css';
import '@fontsource/noto-sans/devanagari-400.css';
import '@fontsource/noto-sans/devanagari-500.css';
import '@fontsource/noto-sans/devanagari-600.css';
import '@fontsource/noto-sans/devanagari-700.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';

// Fontsource uses font-display: swap. A late swap changes line counts and
// moves the sheet, so re-declare the same bundled files with optional display
// and preload them before first paint. A late font is skipped, never swapped.
import jakarta500 from '@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-500-normal.woff2?url';
import jakarta600 from '@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-600-normal.woff2?url';
import jakarta700 from '@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-700-normal.woff2?url';
import jakarta800 from '@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-800-normal.woff2?url';
import notoLatin400 from '@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff2?url';
import notoLatin500 from '@fontsource/noto-sans/files/noto-sans-latin-500-normal.woff2?url';
import notoLatin600 from '@fontsource/noto-sans/files/noto-sans-latin-600-normal.woff2?url';
import notoLatin700 from '@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff2?url';
import notoDev400 from '@fontsource/noto-sans/files/noto-sans-devanagari-400-normal.woff2?url';
import notoDev500 from '@fontsource/noto-sans/files/noto-sans-devanagari-500-normal.woff2?url';
import notoDev600 from '@fontsource/noto-sans/files/noto-sans-devanagari-600-normal.woff2?url';
import notoDev700 from '@fontsource/noto-sans/files/noto-sans-devanagari-700-normal.woff2?url';
import mono400 from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2?url';
import mono500 from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2?url';

const OPTIONAL_FACES = [
  ['Plus Jakarta Sans', 500, jakarta500],
  ['Plus Jakarta Sans', 600, jakarta600],
  ['Plus Jakarta Sans', 700, jakarta700],
  ['Plus Jakarta Sans', 800, jakarta800],
  ['Noto Sans', 400, notoLatin400],
  ['Noto Sans', 500, notoLatin500],
  ['Noto Sans', 600, notoLatin600],
  ['Noto Sans', 700, notoLatin700],
  ['Noto Sans', 400, notoDev400],
  ['Noto Sans', 500, notoDev500],
  ['Noto Sans', 600, notoDev600],
  ['Noto Sans', 700, notoDev700],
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
