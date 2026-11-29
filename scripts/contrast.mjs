#!/usr/bin/env node
// Dependency-free WCAG 2.1 contrast audit for the "Emergency Dispatch Docket" palette.
// Every listed pair is used for readable text; each is held to the normal-text
// AA threshold of 4.5:1.

const palette = {
  paper: '#F4F1E8',
  surface: '#FFFDF7',
  'surface-2': '#EAE6D9',
  ink: '#151811',
  'ink-2': '#474C40',
  'ink-3': '#5F6455',
  signal: '#C2391E',
  'signal-on': '#FFF9F0',
  'signal-wash': '#FBEDE8',
};

const AA_NORMAL = 4.5;
const AA_LARGE = 3.0;

const pairs = [
  { label: 'ink / paper', fg: 'ink', bg: 'paper' },
  { label: 'ink / surface', fg: 'ink', bg: 'surface' },
  { label: 'ink / surface-2', fg: 'ink', bg: 'surface-2' },
  { label: 'ink-2 / paper', fg: 'ink-2', bg: 'paper' },
  { label: 'ink-2 / surface', fg: 'ink-2', bg: 'surface' },
  { label: 'ink-3 / paper', fg: 'ink-3', bg: 'paper' },
  { label: 'ink-3 / surface', fg: 'ink-3', bg: 'surface' },
  { label: 'ink-3 / surface-2', fg: 'ink-3', bg: 'surface-2' },
  { label: 'paper / ink (primary button)', fg: 'paper', bg: 'ink' },
  { label: 'paper / signal (call bar)', fg: 'paper', bg: 'signal' },
  { label: 'signal-on / signal', fg: 'signal-on', bg: 'signal' },
  { label: 'signal / paper', fg: 'signal', bg: 'paper' },
  { label: 'signal / surface', fg: 'signal', bg: 'surface' },
  { label: 'signal / signal-wash', fg: 'signal', bg: 'signal-wash' },
  { label: 'ink / signal-wash', fg: 'ink', bg: 'signal-wash' },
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
  };
});

console.log('| Pair | Ratio | AA normal (4.5) | AA large (3.0) |');
console.log('| --- | ---: | :---: | :---: |');
for (const row of rows) {
  console.log(
    `| ${row.label} | ${row.ratio.toFixed(2)}:1 | ${row.normal} | ${row.large} |`,
  );
}

const failures = rows.filter((row) => row.ratio < AA_NORMAL);
if (failures.length > 0) {
  console.log(`FAIL: ${failures.length} pair(s) below 4.5:1.`);
  process.exitCode = 1;
} else {
  console.log(`PASS: all ${rows.length} pairs meet 4.5:1.`);
}
