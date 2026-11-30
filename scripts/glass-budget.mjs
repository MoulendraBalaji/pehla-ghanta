#!/usr/bin/env node
// Dependency-free guard for the glass budget. The minimal layer must not use
// backdrop-filter, and the built CSS may contain at most eight rules that do.
// Each comma-separated rule counts once, even when both prefixes are emitted.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST_ASSETS = path.join(ROOT, 'dist', 'assets');
const MINIMAL = path.join(ROOT, 'src', 'minimal.css');
const BUDGET = 8;
const BACKDROP = /(?:^|[;{])\s*(?:-webkit-)?backdrop-filter\s*:/;

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function findRules(css, source) {
  const rules = [];
  const text = stripComments(css);

  function walk(segment) {
    let buffer = '';
    let index = 0;
    while (index < segment.length) {
      const char = segment[index];
      if (char === '{') {
        const selector = buffer.trim().replace(/\s+/g, ' ');
        let depth = 1;
        let end = index + 1;
        while (end < segment.length && depth > 0) {
          if (segment[end] === '{') depth += 1;
          if (segment[end] === '}') depth -= 1;
          end += 1;
        }
        const body = segment.slice(index + 1, end - 1);
        const groupAtRule = selector.startsWith('@') && !/^@(?:font-face|page|property)\b/.test(selector);
        if (!groupAtRule && BACKDROP.test(`{${body}`)) {
          rules.push({ source, selector: selector || '(anonymous)', body });
        }
        walk(body);
        buffer = '';
        index = end;
        continue;
      }
      buffer += char;
      index += 1;
    }
  }

  walk(text);
  return rules;
}

const sourceMinimal = fs.readFileSync(MINIMAL, 'utf8');
const sourceHits = sourceMinimal.match(/-webkit-backdrop-filter|backdrop-filter/g) || [];

const builtFiles = fs.existsSync(DIST_ASSETS)
  ? fs.readdirSync(DIST_ASSETS).filter((name) => name.endsWith('.css')).sort()
  : [];
const builtRules = builtFiles.flatMap((name) =>
  findRules(fs.readFileSync(path.join(DIST_ASSETS, name), 'utf8'), `dist/assets/${name}`),
);

console.log('| File | Rule | Backdrop declarations |');
console.log('| --- | --- | ---: |');
if (builtRules.length === 0) console.log('| — | — | 0 |');
for (const rule of builtRules) {
  const declarations = rule.body.match(/backdrop-filter\s*:/g) || [];
  console.log(`| ${rule.source} | ${rule.selector.slice(0, 140)} | ${declarations.length} |`);
}

console.log(`\nminimal.css backdrop-filter references: ${sourceHits.length} (required: 0)`);
console.log(`Built-CSS backdrop-filter rules: ${builtRules.length} / ${BUDGET}`);

const failures = [];
if (sourceHits.length > 0) failures.push('minimal.css still contains backdrop-filter');
if (builtRules.length > BUDGET) failures.push(`built CSS exceeds ${BUDGET} backdrop-filter rules`);

if (failures.length > 0) {
  console.log(`FAIL: ${failures.join('; ')}.`);
  process.exitCode = 1;
} else {
  console.log('PASS: glass budget respected.');
}
