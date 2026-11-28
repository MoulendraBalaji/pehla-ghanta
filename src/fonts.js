const loaded = new Set();

export async function loadDesignFonts() {
  if (loaded.has('design')) return;
  loaded.add('design');
  await Promise.all([
    import('@fontsource-variable/fraunces/index.css'),
    import('@fontsource-variable/bricolage-grotesque/index.css'),
    import('@fontsource/noto-sans-devanagari/400.css'),
    import('@fontsource/noto-sans-devanagari/700.css'),
  ]);
}

export async function loadLanguageFont(lang) {
  if (lang === 'te' && !loaded.has('te')) {
    loaded.add('te');
    await import('@fontsource/noto-sans-telugu/400.css');
  }
  if (lang === 'ta' && !loaded.has('ta')) {
    loaded.add('ta');
    await import('@fontsource/noto-sans-tamil/400.css');
  }
}
