import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('../src', import.meta.url));

function sourceFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.(js|jsx|css)$/.test(entry.name) ? [full] : [];
  });
}

describe('no in-app voice input', () => {
  it('never references browser recognition APIs anywhere in src/', () => {
    const forbidden = ['SpeechRecognition', 'webkitSpeechRecognition'];
    const offenders = [];
    for (const file of sourceFiles(SRC)) {
      const text = fs.readFileSync(file, 'utf8');
      for (const word of forbidden) {
        if (text.includes(word)) offenders.push(`${path.relative(SRC, file)}: ${word}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('keeps output-only speech helpers', () => {
    const text = fs.readFileSync(path.join(SRC, 'speech.js'), 'utf8');
    expect(text).toContain('export function speakText');
    expect(text).toContain('export async function copyText');
  });

  it('does not keep a microphone component or a voice loop flag', () => {
    const files = sourceFiles(SRC).map((file) => path.basename(file));
    expect(files).not.toContain('GhantaMic.jsx');
    const features = fs.readFileSync(path.join(SRC, 'features.js'), 'utf8');
    expect(features).not.toMatch(/voiceLoop\s*:/);
  });
});
