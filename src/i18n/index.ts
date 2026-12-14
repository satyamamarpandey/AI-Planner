import en, { type Dict, type TKey } from './en';
import hi from './hi';
import hinglish from './hinglish';
import es from './es';
import fr from './fr';
import de from './de';
import pt from './pt';
import bn from './bn';
import ta from './ta';
import id from './id';
import { useData } from '../store/data';
import { useAuth } from '../store/auth';
export { deviceLanguage } from './device';

export type { TKey };

export interface Language {
  code: string;
  label: string;
  /** BCP-47 locale for speech recognition and text-to-speech */
  speech: string;
  /** locale for dates & numbers */
  intl: string;
  /** how we ask the AI to reply */
  aiName: string;
  dict: Partial<Dict>;
}

export const LANGUAGES: Language[] = [
  { code: 'en', label: 'English', speech: 'en-US', intl: 'en-US', aiName: 'English', dict: en },
  { code: 'hi', label: 'हिन्दी', speech: 'hi-IN', intl: 'hi-IN', aiName: 'Hindi (Devanagari script)', dict: hi },
  {
    code: 'hinglish',
    label: 'Hinglish',
    speech: 'en-IN',
    intl: 'en-IN',
    aiName: 'Hinglish (casual mix of Hindi and English written in Latin script, like Indians text)',
    dict: hinglish,
  },
  { code: 'es', label: 'Español', speech: 'es-ES', intl: 'es-ES', aiName: 'Spanish', dict: es },
  { code: 'fr', label: 'Français', speech: 'fr-FR', intl: 'fr-FR', aiName: 'French', dict: fr },
  { code: 'de', label: 'Deutsch', speech: 'de-DE', intl: 'de-DE', aiName: 'German', dict: de },
  { code: 'pt', label: 'Português', speech: 'pt-BR', intl: 'pt-BR', aiName: 'Brazilian Portuguese', dict: pt },
  { code: 'bn', label: 'বাংলা', speech: 'bn-IN', intl: 'bn-IN', aiName: 'Bengali', dict: bn },
  { code: 'ta', label: 'தமிழ்', speech: 'ta-IN', intl: 'ta-IN', aiName: 'Tamil', dict: ta },
  { code: 'id', label: 'Bahasa Indonesia', speech: 'id-ID', intl: 'id-ID', aiName: 'Indonesian', dict: id },
];

export function getLanguage(code?: string): Language {
  return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];
}

export function translate(lang: string, key: TKey, params?: Record<string, string | number>): string {
  const dict = getLanguage(lang).dict;
  let s = (dict[key] as string | undefined) ?? en[key] ?? String(key);
  if (params) {
    for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
  }
  return s;
}

/** Hook returning a translator bound to the user's language (re-renders on change). */
export function useT() {
  const guest = useAuth((s) => s.guestLang);
  const lang = useData((s) => s.data?.settings.lang) ?? guest;
  const t = (key: TKey, params?: Record<string, string | number>) => translate(lang, key, params);
  return Object.assign(t, { lang, language: getLanguage(lang) });
}

export type T = ReturnType<typeof useT>;
