// Purely visual: the returned segments concatenate back to the exact input.
const KINDS = Object.freeze(['amount', 'time', 'bank', 'ref', 'contact']);

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function literal(value, kind) {
  const text = typeof value === 'object' && value !== null ? value.label : value;
  if (!text || typeof text !== 'string') return null;
  return { pattern: escapeRegExp(text), kind };
}

function patterns(fields = {}) {
  const out = [];
  const add = (entry) => { if (entry) out.push(entry); };
  add(literal(fields.amount, 'amount'));
  add(literal(fields.when, 'time'));
  add(literal(fields.bank, 'bank'));
  add(literal(fields.ref, 'ref'));
  add(literal(fields.scammer, 'contact'));
  out.push(
    { pattern: '₹\\s?\\d[\\d,]*', kind: 'amount' },
    { pattern: '\\b(?:just now|\\d+\\s*(?:minutes?|mins?|hours?|hrs?)\\s*ago|yesterday)\\b', kind: 'time' },
    { pattern: '\\b(?:phonepe|google pay|paytm|sbi|hdfc|icici|axis)\\b', kind: 'bank' },
    { pattern: '[\\w.-]+@[A-Za-z]{2,}', kind: 'contact' },
    { pattern: '\\b(?:\\d[ -]?){10,12}\\d\\b', kind: 'contact' },
    { pattern: '\\b\\d{6,16}\\b', kind: 'ref' },
  );
  return out;
}

export function highlightSegments(text, fields = {}) {
  const source = String(text ?? '');
  const found = [];
  for (const { pattern, kind } of patterns(fields)) {
    if (!KINDS.includes(kind)) continue;
    let matcher;
    try {
      matcher = new RegExp(pattern, 'gi');
    } catch {
      continue;
    }
    for (const match of source.matchAll(matcher)) {
      if (!match[0]) continue;
      found.push({ start: match.index, end: match.index + match[0].length, kind });
    }
  }
  found.sort((a, b) => (a.start - b.start) || (b.end - a.end) || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));

  const kept = [];
  for (const item of found) {
    const last = kept[kept.length - 1];
    if (!last || item.start >= last.end) kept.push(item);
  }

  const segments = [];
  let cursor = 0;
  for (const item of kept) {
    if (item.start > cursor) segments.push({ text: source.slice(cursor, item.start), kind: null });
    segments.push({ text: source.slice(item.start, item.end), kind: item.kind });
    cursor = item.end;
  }
  if (cursor < source.length) segments.push({ text: source.slice(cursor), kind: null });
  return segments;
}

export default highlightSegments;
