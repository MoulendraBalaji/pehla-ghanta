#!/usr/bin/env node
// Dependency-free WCAG 2.1 contrast audit for the "Signal on Night" palette.
// Every listed pair is used for readable text/UI content and is held to the
// normal-text AA threshold (4.5:1); signal/night also passes that threshold.

const palette = {
  night: '#0B0E14',
  'night-2': '#141926',
  'night-3': '#1D2433',
  line: '#2A3347',
  text: '#F5F2EA',
  muted: '#A8B0C3',
  amber: '#FFB43B',
  'amber-ink': '#1A1204',
  signal: '#FF5A3C',
  mint: '#46E0A0',
  paper: '#F4EFE4',
  'paper-ink': '#14171F',
};

const AA_NORMAL = 4.5;
const AA_LARGE = 3.0;

const pairs = [
  { label: 'text / night', fg: 'text', bg: 'night' },
  { label: 'text / night-2', fg: 'text', bg: 'night-2' },
  { label: 'text / night-3', fg: 'text', bg: 'night-3' },
  { label: 'muted / night', fg: 'muted', bg: 'night' },
  { label: 'muted / night-2', fg: 'muted', bg: 'night-2' },
  { label: 'amber / amber-ink (primary button)', fg: 'amber', bg: 'amber-ink' },
  { label: 'amber / night', fg: 'amber', bg: 'night' },
  { label: 'signal / night', fg: 'signal', bg: 'night' },
  { label: 'signal / night-2', fg: 'signal', bg: 'night-2' },
  { label: 'mint / night', fg: 'mint', bg: 'night' },
  { label: 'paper / paper-ink', fg: 'paper', bg: 'paper-ink' },
  { label: 'paper-ink / paper', fg: 'paper-ink', bg: 'paper' },
  { label: 'paper-ink / signal (if used)', fg: 'paper-ink', bg: 'signal' },
  { label: 'night / paper', fg: 'night', bg: 'paper' },
  { label: 'signal / amber-ink', fg: 'signal', bg: 'amber-ink' },
];

function channels(hex) {
  const value = hex.replace('#', '');
  return [0, 2, 4].map((start) => Number.parseInt(value.slice(start, start + 2), 16));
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

const rows = pairs.map(({ label, fg, bg }) => {
  const ratio = contrastRatio(palette[fg], palette[bg]);
  return {
    label,
    ratio,
    normal: ratio >= AA_NORMAL ? 'PASS' : 'FAIL',
    large: ratio >= AA_LARGE ? 'PASS' : 'FAIL',
    requiredNormal: true,
  };
});

console.log('| Pair | Ratio | AA normal (4.5) | AA large (3.0) |');
console.log('| --- | ---: | :---: | :---: |');
for (const row of rows) {
  console.log(
    `| ${row.label} | ${row.ratio.toFixed(2)}:1 | ${row.normal} | ${row.large} |`,
  );
}

const failures = rows.filter((row) => row.requiredNormal && row.ratio < AA_NORMAL);
if (failures.length > 0) {
  console.log(`FAIL: ${failures.length} required-normal pair(s) below 4.5:1.`);
  process.exitCode = 1;
} else {
  console.log(`PASS: all ${rows.length} required-normal pairs meet 4.5:1.`);
}
