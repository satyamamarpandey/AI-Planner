import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';

// expo-speech-recognition is a native module: it exists in dev/production builds but not in Expo Go.
// Load it defensively so the rest of the app keeps working everywhere.
let SR: typeof import('expo-speech-recognition') | null = null;
try {
  SR = require('expo-speech-recognition');
} catch {
  SR = null;
}

export function voiceSupported(): boolean {
  try {
    return !!SR?.ExpoSpeechRecognitionModule?.isRecognitionAvailable?.();
  } catch {
    return false;
  }
}

/**
 * Push-to-talk speech recognition.
 * onFinal fires with the final transcript when the user stops speaking (or taps stop).
 */
export function useVoice(lang: string, onFinal: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState('');
  const [error, setError] = useState<string | null>(null);
  const finalRef = useRef('');
  const cb = useRef(onFinal);
  cb.current = onFinal;
  const active = useRef(false);

  useEffect(() => {
    const mod = SR?.ExpoSpeechRecognitionModule;
    if (!mod) return;
    const subs = [
      mod.addListener('start', () => {
        if (!active.current) return;
        setListening(true);
      }),
      mod.addListener('result', (e: any) => {
        if (!active.current) return;
        const text = e.results?.[0]?.transcript ?? '';
        setPartial(text);
        if (e.isFinal) finalRef.current = text;
      }),
      mod.addListener('error', (e: any) => {
        if (!active.current) return;
        if (e.error !== 'no-speech' && e.error !== 'aborted') setError(e.message ?? e.error);
      }),
      mod.addListener('end', () => {
        if (!active.current) return;
        active.current = false;
        setListening(false);
        const text = (finalRef.current || '').trim();
        setPartial('');
        finalRef.current = '';
        if (text) cb.current(text);
      }),
    ];
    return () => subs.forEach((s: any) => s?.remove?.());
  }, []);

  const start = useCallback(async () => {
    setError(null);
    const mod = SR?.ExpoSpeechRecognitionModule;
    if (!mod) {
      setError('unavailable');
      return false;
    }
    try {
      const perm = await mod.requestPermissionsAsync();
      if (!perm.granted) {
        setError('permission');
        return false;
      }
      Speech.stop();
      finalRef.current = '';
      active.current = true;
      mod.start({
        lang,
        interimResults: true,
        continuous: false,
        addsPunctuation: true,
        // contextual hints help recognition of planner vocabulary
        contextualStrings: ['remind me', 'tomorrow', 'today', 'meeting', 'gym', 'focus', 'kal', 'aaj', 'baje'],
      });
      return true;
    } catch (e: any) {
      active.current = false;
      setError(e?.message ?? 'unavailable');
      return false;
    }
  }, [lang]);

  const stop = useCallback(() => {
    try {
      SR?.ExpoSpeechRecognitionModule?.stop();
    } catch {}
  }, []);

  const toggle = useCallback(() => (listening ? (stop(), Promise.resolve(true)) : start()), [listening, start, stop]);

  return { listening, partial, error, start, stop, toggle, supported: !!SR };
}

/** Text-to-speech in the user's language. Strips emoji and bullets so it sounds natural. */
export function speak(text: string, lang: string) {
  const clean = text
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/[•*_#>`]/g, '')
    .trim();
  if (!clean) return;
  Speech.stop();
  Speech.speak(clean, { language: lang, rate: 1.0, pitch: 1.0 });
}

export const stopSpeaking = () => Speech.stop();
