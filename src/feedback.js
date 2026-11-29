// Output feedback is opt-in: quiet mode suppresses both paths. Every browser
// API is feature-checked because these are enhancements, not core functions.
export function gentleBuzz() {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    // Browsers block vibration without a real gesture; skip instead of logging.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    navigator.vibrate(12);
  } catch {
    // Vibration is optional.
  }
}

export function playConfirmationSound(enabled = false, quiet = false) {
  if (!enabled || quiet) return;
  try {
    const Ctor = window?.AudioContext || window?.webkitAudioContext || globalThis.AudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.04, ctx.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.12);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start();
    oscillator.stop(ctx.currentTime + 0.13);
    oscillator.onended = () => {
      try {
        ctx.close?.();
      } catch {
        // Context cleanup is best-effort.
      }
    };
  } catch {
    // Sound is optional; text and receipts always work.
  }
}
