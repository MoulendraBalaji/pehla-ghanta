// A burst is a normal dictation paste/utterance, not an ordinary keystroke.
export function isDictationBurst(prev, next) {
  const before = String(prev || '').length;
  const after = String(next || '').length;
  return after - before >= 8;
}

export default isDictationBurst;
