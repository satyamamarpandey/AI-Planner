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
  /** primary button gradient + its text color */
  primary: [string, string];
  onPrimary: string;
  /** solid active fill (icon buttons, selected tab pill) + content color */
  solid: string;
  onSolid: string;
  /** selected segment / nav item background + text */
  activeBg: string;
  onActive: string;
  sheet: string;
  sidebar: [string, string];
  bar: string;
  heat: string[];
  /** fill of a ticked check circle (defaults to accent) */
  checkFill?: string;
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
  primary: ['#e9dcff', '#f7c2de'],
  onPrimary: '#1b0f2a',
  solid: '#c3a6ff',
  onSolid: '#1b0f2a',
  activeBg: 'rgba(195,166,255,0.2)',
  onActive: '#f6f0ff',
  sheet: '#1f1230',
  sidebar: ['rgba(255,255,255,0.07)', 'rgba(120,80,220,0.35)'],
  bar: 'rgba(30,18,46,0.94)',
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
  primary: ['#b89cff', '#f3a3cb'],
  onPrimary: '#2a1940',
  solid: '#8a5cf0',
  onSolid: '#ffffff',
  activeBg: 'rgba(138,92,240,0.14)',
  onActive: '#2a1940',
  sheet: '#fbf7ff',
  sidebar: ['rgba(255,255,255,0.8)', 'rgba(200,170,255,0.5)'],
  bar: 'rgba(255,255,255,0.94)',
  heat: ['rgba(110,70,170,0.08)', '#e3d3ff', '#c9a9f5', '#e59ac4', '#d9659e', '#b8427c'],
};

/** Pearl: soft grey glass, black pills, white cards — calm and neutral. */
const pearl: Palette = {
  dark: false,
  bg: ['#eef0f1', '#e6e8ea', '#f4f3f1'],
  glow1: 'rgba(255, 255, 255, 0.9)',
  glow2: 'rgba(214, 220, 226, 0.8)',
  card: 'rgba(255,255,255,0.66)',
  cardStrong: 'rgba(255,255,255,0.92)',
  border: 'rgba(0,0,0,0.07)',
  text: '#141414',
  sub: 'rgba(20,20,20,0.62)',
  faint: 'rgba(20,20,20,0.35)',
  accent: '#1c1c1e',
  accent2: '#e58aa0',
  water: '#3d8fe0',
  good: '#5aa469',
  warn: '#e08a3c',
  danger: '#d64545',
  gold: '#c99a1c',
  inputBg: 'rgba(255,255,255,0.85)',
  track: 'rgba(0,0,0,0.07)',
  overlay: 'rgba(30,30,30,0.28)',
  heat: ['rgba(0,0,0,0.05)', '#d7e8d9', '#a9d1b0', '#79b887', '#5aa469', '#3a7d4a'],
  primary: ['#151515', '#2b2b2b'],
  onPrimary: '#ffffff',
  solid: '#151515',
  onSolid: '#ffffff',
  activeBg: '#151515',
  onActive: '#ffffff',
  sheet: '#f7f7f6',
  sidebar: ['rgba(255,255,255,0.85)', 'rgba(235,237,239,0.9)'],
  bar: 'rgba(255,255,255,0.92)',
  checkFill: '#6aaa72',
};

export const THEMES = { dark, light, pearl };

export function useTheme(): Palette {
  const sys = useColorScheme();
  const mode = useData((s) => s.data?.settings.theme ?? 'dark');
  if (mode === 'pearl') return pearl;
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
