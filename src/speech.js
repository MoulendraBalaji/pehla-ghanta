export function getRecognitionSupport() {
  if (typeof window === 'undefined') return { supported: false, reason: 'no-window' };
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) return { supported: false, reason: 'unsupported' };
  const host = window.location.hostname;
  const local = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  if (!window.isSecureContext && !local) return { supported: false, reason: 'insecure' };
  return { supported: true, reason: null, Recognition };
}

export function createRecognition({ lang = 'en-IN', whisper = false, onInterim, onFinal, onError, onEnd }) {
  const support = getRecognitionSupport();
  if (!support.supported) return null;

  const recognition = new support.Recognition();
  recognition.lang = lang;
  recognition.continuous = Boolean(whisper);
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  const silenceMs = whisper ? 9000 : 3500;
  let silenceTimer = null;
  let finalSent = false;
  let running = false;

  const armSilence = () => {
    if (silenceTimer) window.clearTimeout(silenceTimer);
    silenceTimer = window.setTimeout(() => {
      if (running) {
        try {
          recognition.stop();
        } catch {
          // Already stopped.
        }
      }
    }, silenceMs);
  };

  recognition.onresult = (event) => {
    let interim = '';
    let final = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i];
      if (result.isFinal) final += result[0].transcript;
      else interim += result[0].transcript;
    }
    if (interim) onInterim?.(interim);
    if (final && !finalSent) {
      finalSent = true;
      onFinal?.(final);
    }
    armSilence();
  };

  recognition.onerror = (event) => {
    running = false;
    if (silenceTimer) window.clearTimeout(silenceTimer);
    onError?.(event?.error || 'unknown');
  };

  recognition.onend = () => {
    running = false;
    if (silenceTimer) window.clearTimeout(silenceTimer);
    onEnd?.();
  };

  return {
    start() {
      finalSent = false;
      try {
        recognition.start();
        running = true;
        armSilence();
        return true;
      } catch {
        onError?.('already_started');
        return false;
      }
    },
    stop() {
      running = false;
      if (silenceTimer) window.clearTimeout(silenceTimer);
      try {
        recognition.stop();
      } catch {
        // Already stopped.
      }
    },
  };
}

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

export function speakText(text, lang = 'en', onNoVoice, onEnd) {
  if (typeof window === 'undefined' || !window.speechSynthesis) {
    onNoVoice?.();
    return () => {};
  }

  let cancelled = false;
  let spoke = false;
  let voicesTimer = null;
  const chunks = String(text).match(/[^.!?।]+[.!?।]*\s*/g) || [String(text)];
  const preferred = lang === 'hi' ? 'hi' : 'en';

  const begin = () => {
    if (cancelled || spoke) return;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) {
      onNoVoice?.();
      return;
    }
    spoke = true;
    if (voicesTimer) window.clearTimeout(voicesTimer);
    window.speechSynthesis.cancel();
    chunks.forEach((chunk, index) => {
      const utterance = new SpeechSynthesisUtterance(chunk.trim());
      utterance.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
      const voice = voices.find((v) => v.lang.toLowerCase().startsWith(preferred));
      if (voice) utterance.voice = voice;
      utterance.rate = 0.95;
      // Only the final chunk reports completion. Earlier onend events would
      // make the UI think the whole report had finished after one sentence.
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
  };

  if (window.speechSynthesis.getVoices().length) {
    begin();
  } else {
    window.speechSynthesis.addEventListener('voiceschanged', begin, { once: true });
    voicesTimer = window.setTimeout(() => {
      if (!spoke && !cancelled) {
        window.speechSynthesis.removeEventListener('voiceschanged', begin);
        onNoVoice?.();
      }
    }, 2000);
  }

  return () => {
    cancelled = true;
    if (voicesTimer) window.clearTimeout(voicesTimer);
    window.speechSynthesis.removeEventListener('voiceschanged', begin);
    window.speechSynthesis.cancel();
  };
}
