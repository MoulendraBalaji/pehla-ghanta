// Civic utility type system. Fontsource CSS keeps font-display: swap and its
// unicode-range subsets; only the two first-paint faces are preloaded.
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/noto-sans/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-400.css';

import jakarta700 from '@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-700-normal.woff2?url';
import notoLatin400 from '@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff2?url';

const PRELOADS = [
  ['Plus Jakarta Sans 700', jakarta700],
  ['Noto Sans 400 Latin', notoLatin400],
];

if (typeof document !== 'undefined') {
  for (const [label, url] of PRELOADS) {
    if (document.querySelector(`link[rel="preload"][data-font="${label}"]`)) continue;
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'font';
    link.type = 'font/woff2';
    link.href = url;
    link.crossOrigin = '';
    link.dataset.font = label;
    document.head.appendChild(link);
  }
}

const loaded = new Set();

export async function loadLanguageFont(lang) {
  if (loaded.has(lang)) return;
  try {
    if (lang === 'hi') {
      await Promise.all([
        import('@fontsource/noto-sans/devanagari-400.css'),
        import('@fontsource/noto-sans/devanagari-600.css'),
      ]);
    }
    if (lang === 'te') await import('@fontsource/noto-sans-telugu/400.css');
    if (lang === 'ta') await import('@fontsource/noto-sans-tamil/400.css');
    loaded.add(lang);
  } catch {
    // Optional language fonts must never break the app.
  }
}

export default loadLanguageFont;
