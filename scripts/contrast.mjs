#!/usr/bin/env node
// Dependency-free WCAG 2.1 contrast audit for the Civic-FinTech palette.
// Every listed pair is used for readable text in Daylight or Quiet mode;
// each is held to the normal-text AA threshold of 4.5:1.

const day = {
  canvas: '#F8FAFC',
  surface: '#FFFFFF',
  surface2: '#F1F5F9',
  ink: '#0F172A',
  ink2: '#475569',
  ink3: '#64748B',
  primary: '#1E3A8A',
  onPrimary: '#FFFFFF',
  primaryWash: '#EFF6FF',
  accent: '#0F766E',
  onAccent: '#FFFFFF',
  accentWash: '#CCFBF1',
  danger: '#B91C1C',
  onDanger: '#FFFFFF',
  dangerWash: '#FEF2F2',
  success: '#15803D',
  onSuccess: '#FFFFFF',
  successWash: '#F0FDF4',
  warning: '#92400E',
  warningWash: '#FFFBEB',
};

// Translucent glass tokens are composited over the canvas before measuring.
const glassDay = {
  surface: { color: [255, 255, 255], alpha: 0.78 },
  row: { color: [255, 255, 255], alpha: 0.68 },
  danger: { color: [185, 28, 28], alpha: 0.96 },
};
const glassNight = {
  surface: { color: [30, 41, 59], alpha: 0.88 },
  row: { color: [30, 41, 59], alpha: 0.82 },
  danger: { color: [248, 113, 113], alpha: 0.96 },
};

const night = {
  canvas: '#0B1120',
  surface: '#1E293B',
  surface2: '#0F172A',
  ink: '#F1F5F9',
  ink2: '#CBD5E1',
  ink3: '#94A3B8',
  primary: '#1E3A8A',
  onPrimary: '#FFFFFF',
  primaryWash: '#172554',
  primaryText: '#93C5FD',
  accent: '#2DD4BF',
  onAccent: '#0B1120',
  accentWash: '#134E4A',
  danger: '#F87171',
  onDanger: '#0B1120',
  dangerWash: '#2A1416',
  success: '#4ADE80',
  onSuccess: '#0B1120',
  successWash: '#0F2A1B',
  warning: '#FCD34D',
  warningWash: '#2A2110',
};

const pairs = [
  ['day ink / canvas', day.ink, day.canvas],
  ['day ink / surface', day.ink, day.surface],
  ['day ink / surface-2', day.ink, day.surface2],
  ['day ink-2 / canvas', day.ink2, day.canvas],
  ['day ink-2 / surface', day.ink2, day.surface],
  ['day ink-2 / surface-2', day.ink2, day.surface2],
  ['day ink-3 / canvas', day.ink3, day.canvas],
  ['day ink-3 / surface', day.ink3, day.surface],
  ['day navy / primary wash', day.primary, day.primaryWash],
  ['day white / navy', day.onPrimary, day.primary],
  ['day teal / teal wash', day.accent, day.accentWash],
  ['day white / teal', day.onAccent, day.accent],
  ['day crimson / canvas', day.danger, day.canvas],
  ['day crimson / danger wash', day.danger, day.dangerWash],
  ['day white / crimson', day.onDanger, day.danger],
  ['day green / green wash', day.success, day.successWash],
  ['day white / green', day.onSuccess, day.success],
  ['day warning / warning wash', day.warning, day.warningWash],
  ['quiet ink / canvas', night.ink, night.canvas],
  ['quiet ink / surface', night.ink, night.surface],
  ['quiet ink / surface-2', night.ink, night.surface2],
  ['quiet ink-2 / canvas', night.ink2, night.canvas],
  ['quiet ink-2 / surface', night.ink2, night.surface],
  ['quiet ink-2 / surface-2', night.ink2, night.surface2],
  ['quiet ink-3 / canvas', night.ink3, night.canvas],
  ['quiet ink-3 / surface', night.ink3, night.surface],
  ['quiet blue / navy wash', night.primaryText, night.primaryWash],
  ['quiet white / navy', night.onPrimary, night.primary],
  ['quiet teal / teal wash', night.accent, night.accentWash],
  ['quiet canvas / teal', night.onAccent, night.accent],
  ['quiet crimson / canvas', night.danger, night.canvas],
  ['quiet crimson / danger wash', night.danger, night.dangerWash],
  ['quiet canvas / crimson', night.onDanger, night.danger],
  ['quiet green / green wash', night.success, night.successWash],
  ['quiet canvas / green', night.onSuccess, night.success],
  ['quiet warning / warning wash', night.warning, night.warningWash],

  ['day ink / glass surface', day.ink, composite(glassDay.surface, day.canvas)],
  ['day ink-2 / glass surface', day.ink2, composite(glassDay.surface, day.canvas)],
  ['day ink-3 / glass surface', day.ink3, composite(glassDay.surface, day.canvas)],
  ['day ink / glass row', day.ink, composite(glassDay.row, day.canvas)],
  ['day ink-2 / glass row', day.ink2, composite(glassDay.row, day.canvas)],
  ['day ink-3 / glass row', day.ink3, composite(glassDay.row, day.canvas)],
  ['day white / glass danger', day.onDanger, composite(glassDay.danger, day.canvas)],

  ['quiet ink / dark glass surface', night.ink, composite(glassNight.surface, night.canvas)],
  ['quiet ink-2 / dark glass surface', night.ink2, composite(glassNight.surface, night.canvas)],
  ['quiet ink-3 / dark glass surface', night.ink3, composite(glassNight.surface, night.canvas)],
  ['quiet ink / dark glass row', night.ink, composite(glassNight.row, night.canvas)],
  ['quiet ink-2 / dark glass row', night.ink2, composite(glassNight.row, night.canvas)],
  ['quiet ink-3 / dark glass row', night.ink3, composite(glassNight.row, night.canvas)],
  ['quiet canvas / glass danger', night.onDanger, composite(glassNight.danger, night.canvas)],
];

const AA_NORMAL = 4.5;
const AA_LARGE = 3.0;

function channels(hex) {
  const value = hex.replace('#', '');
  return [0, 2, 4].map((start) => Number.parseInt(value.slice(start, start + 2), 16));
}

function composite({ color, alpha }, backdrop) {
  const base = channels(backdrop);
  const mixed = color.map((channel, index) => Math.round(channel * alpha + base[index] * (1 - alpha)));
  return `#${mixed.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

function relativeLuminance(hex) {
  const [r, g, b] = channels(hex).map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg, bg) {
  const a = relativeLuminance(fg);
  const b = relativeLuminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const rows = pairs.map(([label, fg, bg]) => {
  const ratio = contrastRatio(fg, bg);
  return { label, ratio, normal: ratio >= AA_NORMAL ? 'PASS' : 'FAIL', large: ratio >= AA_LARGE ? 'PASS' : 'FAIL' };
});

console.log('| Pair | Ratio | AA normal (4.5) | AA large (3.0) |');
console.log('| --- | ---: | :---: | :---: |');
for (const row of rows) {
  console.log(`| ${row.label} | ${row.ratio.toFixed(2)}:1 | ${row.normal} | ${row.large} |`);
}

const failures = rows.filter((row) => row.ratio < AA_NORMAL);
if (failures.length > 0) {
  console.log(`FAIL: ${failures.length} pair(s) below 4.5:1.`);
  process.exitCode = 1;
} else {
  console.log(`PASS: all ${rows.length} pairs meet 4.5:1.`);
}
