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
    const subs = [
      m.addListener('start', () => mine() && setListening(true)),
      m.addListener('result', (e: any) => {
        if (!mine()) return;
        const text: string = e.results?.[0]?.transcript ?? '';
        setPartial(text);
        o.current.onPartial?.(text);
        if (e.isFinal) {
          if (o.current.continuous) {
            if (text.trim()) cb.current(text.trim());
            setPartial('');
          } else finalRef.current = text;
        }
      }),
      m.addListener('volumechange', (e: any) => {
        if (!mine()) return;
        // value is -2..10; map to 0..1
        o.current.onVolume?.(Math.max(0, Math.min(1, (Number(e.value) + 2) / 12)));
      }),
      m.addListener('error', (e: any) => {
        if (!mine()) return;
        if (e.error !== 'no-speech' && e.error !== 'aborted' && e.error !== 'speech-timeout') setError(e.message ?? e.error);
      }),
      m.addListener('end', () => {
        if (!mine()) return;
        setListening(false);
        o.current.onVolume?.(0);
        const text = (finalRef.current || '').trim();
        setPartial('');
        finalRef.current = '';
        setOwner(null);
        if (text && !o.current.continuous) cb.current(text);
      }),
    ];
    return () => {
      subs.forEach((s: any) => s?.remove?.());
      if (owner === myId) {
        try {
          m.abort();
        } catch {}
        setOwner(null);
      }
    };
  }, [myId]);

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
      setOwner(myId);
      m.start({
        lang,
        interimResults: true,
        continuous: !!o.current.continuous,
        addsPunctuation: true,
        contextualStrings: [...PLANNER_WORDS, ...(o.current.contextual ?? [])],
        volumeChangeEventOptions: { enabled: !!o.current.onVolume, intervalMillis: 120 },
        // Let people pause briefly mid-sentence without being cut off (Android; may be ignored by some recognizers).
        androidIntentOptions: { EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: o.current.continuous ? 2500 : 1400 },
      });
      return true;
    } catch (e: any) {
      setOwner(null);
      setError(e?.message ?? 'unavailable');
      return false;
    }
  }, [lang, myId]);

  const stop = useCallback(() => {
    if (owner !== myId) return;
    try {
      mod()?.stop();
    } catch {}
  }, [myId]);

  const abort = useCallback(() => {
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

/** Text-to-speech in the user's language. Resolves when speaking ends (or is stopped). */
export function speak(text: string, lang: string, rate = 1): Promise<void> {
  const clean = speechText(text);
  if (!clean) return Promise.resolve();
  Speech.stop();
  const max = Platform.OS === 'android' ? Math.min(3900, Speech.maxSpeechInputLength || 3900) : 20000;
  return new Promise((resolve) => {
    const end = () => {
      setSpeaking(false);
      resolve();
    };
    setSpeaking(true);
    Speech.speak(clean.slice(0, max), { language: lang, rate, pitch: 1.0, onDone: end, onStopped: end, onError: end });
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
