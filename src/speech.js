// Output-only helpers. Dictation is handled by Wispr Flow or the keyboard mic
// key into a normal text box; this module never opens a microphone.

export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the hidden textarea, which works over plain http.
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

// User-tapped only. There is no autoplay path anywhere in the app.
export function speakText(text, lang = 'en', onNoVoice, onEnd) {
  let Utterance;
  try {
    Utterance = window?.SpeechSynthesisUtterance || globalThis.SpeechSynthesisUtterance;
    if (typeof window === 'undefined' || !Utterance || !window.speechSynthesis) {
      onNoVoice?.();
      return () => {};
    }
  } catch {
    return () => {};
  }

  let cancelled = false;
  let spoke = false;
  let voicesTimer = null;
  let finished = false;
  const chunks = String(text).match(/[^.!?।]+[.!?।]*\s*/g) || [String(text)];
  const preferred = lang === 'hi' ? 'hi' : 'en';

  const begin = () => {
    if (cancelled || spoke || finished) return;
    try {
      const voices = window.speechSynthesis.getVoices();
      if (!voices.length) {
        finished = true;
        onNoVoice?.();
        return;
      }
      spoke = true;
      if (voicesTimer) window.clearTimeout(voicesTimer);
      window.speechSynthesis.cancel();
      chunks.forEach((chunk, index) => {
        const utterance = new Utterance(chunk.trim());
        utterance.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
        const voice = voices.find((v) => v.lang.toLowerCase().startsWith(preferred));
        if (voice) utterance.voice = voice;
        utterance.rate = 0.95;
        if (index === chunks.length - 1) {
          utterance.onend = () => {
            if (!cancelled) onEnd?.();
          };
          utterance.onerror = () => {
            if (!cancelled) onNoVoice?.();
          };
        }
        window.speechSynthesis.speak(utterance);
      });
    } catch {
      finished = true;
      onNoVoice?.();
    }
  };

  try {
    if (window.speechSynthesis.getVoices().length) {
      begin();
    } else {
      window.speechSynthesis.addEventListener('voiceschanged', begin, { once: true });
      voicesTimer = window.setTimeout(() => {
        if (!spoke && !cancelled) {
          try {
            window.speechSynthesis.removeEventListener('voiceschanged', begin);
          } catch {
            // Feature check already passed.
          }
          finished = true;
          onNoVoice?.();
        }
      }, 2000);
    }
  } catch {
    finished = true;
    onNoVoice?.();
  }

  return () => {
    cancelled = true;
    try {
      if (voicesTimer) window.clearTimeout(voicesTimer);
      window.speechSynthesis?.removeEventListener?.('voiceschanged', begin);
      window.speechSynthesis?.cancel?.();
    } catch {
      // Cleanup is best-effort.
    }
  };
}

export default speakText;
