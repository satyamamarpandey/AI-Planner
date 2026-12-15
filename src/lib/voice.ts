import * as Speech from 'expo-speech';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

// expo-speech-recognition is a native module: it exists in dev/production builds (and in web browsers
// with the Web Speech API) but not in Expo Go. Load it defensively so the rest of the app keeps working.
let SR: typeof import('expo-speech-recognition') | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  SR = require('expo-speech-recognition');
} catch {
  SR = null;
}
const mod = () => SR?.ExpoSpeechRecognitionModule;

export function voiceSupported(): boolean {
  try {
    return !!mod()?.isRecognitionAvailable?.();
  } catch {
    return false;
  }
}

// ---------- One recognizer, many users ----------
// Only one hook instance may own the recognizer at a time. Others ignore its events.
let owner: number | null = null;
let seq = 0;
const ownerListeners = new Set<() => void>();
const setOwner = (id: number | null) => {
  owner = id;
  ownerListeners.forEach((f) => f());
};
export const recognizerBusy = () => owner !== null;
export function onRecognizerFree(fn: () => void) {
  const wrapped = () => owner === null && fn();
  ownerListeners.add(wrapped);
  return () => {
    ownerListeners.delete(wrapped);
  };
}

// ---------- Speaking state (so listeners never transcribe the app's own voice) ----------
let speakingNow = false;
const speakListeners = new Set<(s: boolean) => void>();
const setSpeaking = (s: boolean) => {
  speakingNow = s;
  speakListeners.forEach((f) => f(s));
};
export const isSpeaking = () => speakingNow;
export function onSpeakingChange(fn: (s: boolean) => void) {
  speakListeners.add(fn);
  return () => {
    speakListeners.delete(fn);
  };
}

const SILENCE_MS = 1800;
const PLANNER_WORDS = ['remind me', 'tomorrow', 'today', 'meeting', 'gym', 'focus', 'grocery list', 'spent', 'bill', 'kal', 'aaj', 'baje'];

export interface VoiceOptions {
  /** Keep listening across pauses (Android 13+, iOS). Each final segment is delivered separately. */
  continuous?: boolean;
  /** Extra words that improve recognition. */
  contextual?: string[];
  /** Live input level 0..1 for animations. */
  onVolume?: (v: number) => void;
  /** Called for every interim transcript. */
  onPartial?: (text: string) => void;
}

/**
 * Speech recognition hook.
 * - push-to-talk (default): onFinal fires once with the whole utterance when the user stops speaking.
 * - continuous: onFinal fires for every final segment until stop() is called.
 */
export function useVoice(lang: string, onFinal: (text: string) => void, opts: VoiceOptions = {}) {
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [myId] = useState(() => ++seq);
  const finalRef = useRef('');
  /** Latest words heard (interim or final) — used when a phone never sends a final result. */
  const lastRef = useRef('');
  /** One delivery per push-to-talk session, whichever path gets there first. */
  const deliveredRef = useRef(false);
  const deliverRef = useRef<(text: string) => void>(() => {});
  const timers = useRef<{ silence?: ReturnType<typeof setTimeout>; hard?: ReturnType<typeof setTimeout>; max?: ReturnType<typeof setTimeout> }>({});
  const clearTimers = () => {
    const t = timers.current;
    if (t.silence) clearTimeout(t.silence);
    if (t.hard) clearTimeout(t.hard);
    if (t.max) clearTimeout(t.max);
    timers.current = {};
  };
  const cb = useRef(onFinal);
  const o = useRef(opts);
  // Keep the latest callbacks without re-subscribing the native listeners.
  useLayoutEffect(() => {
    cb.current = onFinal;
    o.current = opts;
  });

  useEffect(() => {
    const m = mod();
    if (!m) return;
    const mine = () => owner === myId;
    // Push-to-talk: hand the words over once, then release the microphone right away.
    const deliver = (text: string) => {
      if (deliveredRef.current) return;
      deliveredRef.current = true;
      clearTimers();
      const clean = text.trim();
      setListening(false);
      setPartial('');
      o.current.onVolume?.(0);
      finalRef.current = '';
      lastRef.current = '';
      if (owner === myId) {
        try {
          m.abort();
        } catch {}
        setOwner(null);
      }
      if (clean) cb.current(clean);
    };
    deliverRef.current = deliver;
    // If another screen takes the microphone, this one is no longer listening.
    const onOwner = () => {
      if (owner !== myId) {
        clearTimers();
        setListening(false);
        setPartial('');
      }
    };
    ownerListeners.add(onOwner);
    // Some Android recognizers keep listening long after the person stops talking (or never send a
    // final result). After a short silence we stop them ourselves, and if they still don't finish,
    // we use the last words they reported.
    const armSilence = () => {
      if (o.current.continuous) return;
      const t = timers.current;
      if (t.silence) clearTimeout(t.silence);
      t.silence = setTimeout(() => {
        if (!mine() || deliveredRef.current) return;
        try {
          m.stop();
        } catch {}
        t.hard = setTimeout(() => mine() && deliver(finalRef.current || lastRef.current), 1500);
      }, SILENCE_MS);
    };
    const subs = [
      m.addListener('start', () => mine() && setListening(true)),
      m.addListener('result', (e: any) => {
        if (!mine()) return;
        const text: string = e.results?.[0]?.transcript ?? '';
        if (text) lastRef.current = text;
        setPartial(text);
        o.current.onPartial?.(text);
        if (e.isFinal) {
          if (o.current.continuous) {
            if (text.trim()) cb.current(text.trim());
            setPartial('');
          } else {
            finalRef.current = text;
            deliver(text || lastRef.current);
          }
        } else if (text) armSilence();
      }),
      m.addListener('volumechange', (e: any) => {
        if (!mine()) return;
        // value is -2..10; map to 0..1
        o.current.onVolume?.(Math.max(0, Math.min(1, (Number(e.value) + 2) / 12)));
      }),
      m.addListener('error', (e: any) => {
        if (!mine()) return;
        if (e.error !== 'no-speech' && e.error !== 'aborted' && e.error !== 'speech-timeout') setError(e.message ?? e.error);
        // An error ends the session; still use whatever was heard.
        if (!o.current.continuous && lastRef.current) deliver(lastRef.current);
      }),
      m.addListener('end', () => {
        if (!mine()) return;
        if (!o.current.continuous) {
          deliver(finalRef.current || lastRef.current);
          return;
        }
        clearTimers();
        setListening(false);
        o.current.onVolume?.(0);
        setPartial('');
        setOwner(null);
      }),
    ];
    return () => {
      subs.forEach((s: any) => s?.remove?.());
      ownerListeners.delete(onOwner);
      clearTimers();
      if (owner === myId) {
        try {
          m.abort();
        } catch {}
        setOwner(null);
      }
    };
  }, [myId]);

  /** Ask the recognizer to finish; if it doesn't within 1.5 s, use what it heard so far. */
  const finishSoon = useCallback(() => {
    if (owner !== myId || deliveredRef.current) return;
    try {
      mod()?.stop();
    } catch {}
    if (o.current.continuous) return;
    const t = timers.current;
    if (t.hard) clearTimeout(t.hard);
    t.hard = setTimeout(() => {
      if (owner === myId) deliverRef.current(finalRef.current || lastRef.current);
    }, 1500);
  }, [myId]);
  const stop = finishSoon;

  const start = useCallback(async () => {
    setError(null);
    const m = mod();
    if (!m) {
      setError('unavailable');
      return false;
    }
    try {
      const perm = await m.requestPermissionsAsync();
      if (!perm.granted) {
        setError('permission');
        return false;
      }
      stopSpeaking();
      // Take the recognizer from whoever has it (e.g. the wake-phrase listener).
      if (owner !== null && owner !== myId) {
        try {
          m.abort();
        } catch {}
      }
      finalRef.current = '';
      lastRef.current = '';
      deliveredRef.current = false;
      clearTimers();
      setOwner(myId);
      // Optimistic: some phones send 'start' late (or never), the UI should react immediately.
      setListening(true);
      m.start({
        lang,
        interimResults: true,
        continuous: !!o.current.continuous,
        // Punctuation only exists on iOS and Android 13+ on-device; asking for it elsewhere can break recognition.
        addsPunctuation: Platform.OS === 'ios',
        contextualStrings: [...PLANNER_WORDS, ...(o.current.contextual ?? [])],
        volumeChangeEventOptions: { enabled: !!o.current.onVolume, intervalMillis: 120 },
      });
      if (!o.current.continuous) {
        // Nobody talks to a planner for 20 seconds in one go: finish with what we have.
        timers.current.max = setTimeout(() => finishSoon(), 20000);
      }
      return true;
    } catch (e: any) {
      setOwner(null);
      setListening(false);
      setError(e?.message ?? 'unavailable');
      return false;
    }
  }, [lang, myId, finishSoon]);

  const abort = useCallback(() => {
    clearTimers();
    if (owner !== myId) return;
    try {
      mod()?.abort();
    } catch {}
    setOwner(null);
    setListening(false);
  }, [myId]);

  const toggle = useCallback(() => (listening ? (stop(), Promise.resolve(true)) : start()), [listening, start, stop]);

  return { listening, partial, error, start, stop, abort, toggle, supported: !!SR };
}

/** Clean text for speech: no emoji, bullets or markdown. */
export function speechText(text: string) {
  return text
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/gu, '')
    .replace(/[•*_#>`]/g, '')
    .replace(/\s+·\s+/g, ', ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

// ---------- Text to speech ----------
let voices: Speech.Voice[] | null = null;
async function loadVoices() {
  if (voices?.length) return voices;
  try {
    voices = await Speech.getAvailableVoicesAsync();
  } catch {
    voices = [];
  }
  return voices;
}
const normLang = (l: string) => l.replace('_', '-').toLowerCase();

/**
 * Pick an installed voice for the language. Asking the engine for a language it has no voice for
 * makes some Android phones stay silent, so we fall back to the device's default voice instead.
 */
async function voiceFor(lang: string): Promise<{ language?: string; voice?: string }> {
  const list = await loadVoices();
  if (!list.length) return { language: lang };
  const want = normLang(lang);
  const base = want.split('-')[0];
  const local = (v: Speech.Voice) => !/network|online/i.test(v.identifier);
  const ranked = [
    ...list.filter((v) => normLang(v.language) === want && local(v)),
    ...list.filter((v) => normLang(v.language) === want),
    ...list.filter((v) => normLang(v.language).split('-')[0] === base && local(v)),
    ...list.filter((v) => normLang(v.language).split('-')[0] === base),
  ];
  const best = ranked.find((v) => v.quality === Speech.VoiceQuality.Enhanced) ?? ranked[0];
  if (best) return { language: best.language, voice: best.identifier };
  // Hinglish & co: English voice reads Latin-script Hindi well enough; otherwise the device default.
  const en = list.find((v) => normLang(v.language).startsWith('en-in')) ?? list.find((v) => normLang(v.language).startsWith('en'));
  return en ? { language: en.language, voice: en.identifier } : {};
}
// Warm the cache early so the first reply isn't delayed.
setTimeout(() => {
  loadVoices().catch(() => {});
}, 1500);

/** Text-to-speech in the user's language. Resolves when speaking ends (or is stopped). */
export async function speak(text: string, lang: string, rate = 1): Promise<void> {
  const clean = speechText(text);
  if (!clean) return;
  Speech.stop();
  const max = Platform.OS === 'android' ? Math.min(3900, Speech.maxSpeechInputLength || 3900) : 20000;
  const chunk = clean.slice(0, max);
  const pick = await voiceFor(lang).catch(() => ({ language: lang }));
  return new Promise((resolve) => {
    let done = false;
    const end = () => {
      if (done) return;
      done = true;
      clearTimeout(guard);
      setSpeaking(false);
      resolve();
    };
    // Some engines never call onDone; never let the conversation hang on that.
    const guard = setTimeout(end, 4000 + (chunk.length * 85) / Math.max(0.5, rate));
    setSpeaking(true);
    Speech.speak(chunk, { ...pick, rate, pitch: 1.0, onDone: end, onStopped: end, onError: end });
  });
}

export const stopSpeaking = () => {
  Speech.stop();
  if (speakingNow) setSpeaking(false);
};

/** Stop listening and speaking whenever the app leaves the foreground (phones don't allow background mic use). */
AppState.addEventListener?.('change', (s) => {
  if (s !== 'active') {
    stopSpeaking();
    if (owner !== null) {
      try {
        mod()?.abort();
      } catch {}
      setOwner(null);
    }
  }
});
