export const GOLDEN_HOUR_MS = 3 * 60 * 60 * 1000;

export function timeLeft(startedAt, now = Date.now()) {
  const start = Number(startedAt);
  if (!Number.isFinite(start)) return { expired: true, hours: 0, minutes: 0, seconds: 0, totalMs: 0 };
  const remaining = Math.max(0, GOLDEN_HOUR_MS - (now - start));
  return {
    expired: remaining <= 0,
    hours: Math.floor(remaining / 3_600_000),
    minutes: Math.floor((remaining % 3_600_000) / 60_000),
    seconds: Math.floor((remaining % 60_000) / 1000),
    totalMs: remaining,
  };
}

export function pad(value) {
  return String(value).padStart(2, '0');
}
