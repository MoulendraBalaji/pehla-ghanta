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

const loaded = new Set();

export async function loadDesignFonts() {
  // Fonts are statically imported so there is no late layout shift.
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
