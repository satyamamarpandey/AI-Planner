import { getLocales } from 'expo-localization';

export const LANG_CODES = ['en', 'hi', 'hinglish', 'es', 'fr', 'de', 'pt', 'bn', 'ta', 'id'];

export function deviceLanguage(): string {
  try {
    const code = getLocales()[0]?.languageCode ?? 'en';
    return LANG_CODES.includes(code) ? code : 'en';
  } catch {
    return 'en';
  }
}
