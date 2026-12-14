import { useColorScheme } from 'react-native';
import { useData } from './store/data';

export interface Palette {
  dark: boolean;
  bg: [string, string, string];
  glow1: string;
  glow2: string;
  card: string;
  cardStrong: string;
  border: string;
  text: string;
  sub: string;
  faint: string;
  accent: string; // lavender
  accent2: string; // pink
  water: string;
  good: string;
  warn: string;
  danger: string;
  gold: string;
  inputBg: string;
  track: string;
  overlay: string;
  heat: string[];
}

const dark: Palette = {
  dark: true,
  bg: ['#120a1c', '#1d1030', '#2c1640'],
  glow1: 'rgba(170, 120, 255, 0.35)',
  glow2: 'rgba(255, 140, 190, 0.22)',
  card: 'rgba(255,255,255,0.065)',
  cardStrong: 'rgba(255,255,255,0.11)',
  border: 'rgba(255,255,255,0.13)',
  text: '#f6f0ff',
  sub: 'rgba(240,230,255,0.68)',
  faint: 'rgba(240,230,255,0.38)',
  accent: '#c3a6ff',
  accent2: '#f6a8cf',
  water: '#7cc6ff',
  good: '#8fe3b0',
  warn: '#ffd27a',
  danger: '#ff8a9a',
  gold: '#ffe08a',
  inputBg: 'rgba(255,255,255,0.07)',
  track: 'rgba(255,255,255,0.12)',
  overlay: 'rgba(8,4,14,0.6)',
  heat: ['rgba(255,255,255,0.06)', '#5b3a73', '#8f5c9e', '#d68bb8', '#f6b3d2', '#ffd6e8'],
};

const light: Palette = {
  dark: false,
  bg: ['#f7f1ff', '#efe4ff', '#fde8f3'],
  glow1: 'rgba(170, 130, 255, 0.28)',
  glow2: 'rgba(255, 150, 200, 0.25)',
  card: 'rgba(255,255,255,0.62)',
  cardStrong: 'rgba(255,255,255,0.85)',
  border: 'rgba(110,70,170,0.14)',
  text: '#2a1940',
  sub: 'rgba(42,25,64,0.66)',
  faint: 'rgba(42,25,64,0.38)',
  accent: '#8a5cf0',
  accent2: '#e0679f',
  water: '#2f97e6',
  good: '#2fa86a',
  warn: '#d99a14',
  danger: '#e04a64',
  gold: '#d6a514',
  inputBg: 'rgba(255,255,255,0.75)',
  track: 'rgba(110,70,170,0.14)',
  overlay: 'rgba(40,20,60,0.35)',
  heat: ['rgba(110,70,170,0.08)', '#e3d3ff', '#c9a9f5', '#e59ac4', '#d9659e', '#b8427c'],
};

export function useTheme(): Palette {
  const sys = useColorScheme();
  const mode = useData((s) => s.data?.settings.theme ?? 'dark');
  const isDark = mode === 'system' ? sys !== 'light' : mode === 'dark';
  return isDark ? dark : light;
}

export const radius = { sm: 12, md: 18, lg: 24, xl: 30, pill: 999 };
export const space = (n: number) => n * 4;

export const CAL_COLORS: Record<string, string> = {
  work: '#9fb4ff',
  personal: '#c3a6ff',
  family: '#f6a8cf',
  health: '#8fe3b0',
  study: '#ffd27a',
};

export const AREA_EMOJI: Record<string, string> = {
  health: '💪',
  career: '🚀',
  money: '💸',
  learning: '📚',
  relationships: '💞',
  mind: '🧘',
  fun: '🎈',
  other: '✨',
};
