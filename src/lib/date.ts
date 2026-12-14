import type { DayPart } from './types';

export const pad = (n: number) => String(n).padStart(2, '0');

export function toKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export const todayKey = () => toKey(new Date());
/** Current time in ms (a plain helper keeps event handlers clear of the compiler's render-purity check). */
export const nowMs = () => Date.now();

export function addDays(d: Date, n: number): Date {
  const c = new Date(d);
  c.setDate(c.getDate() + n);
  return c;
}

export const addDaysKey = (key: string, n: number) => toKey(addDays(fromKey(key), n));

export function startOfWeek(d: Date, monday = true): Date {
  const c = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = c.getDay();
  const diff = monday ? (day === 0 ? -6 : 1 - day) : -day;
  return addDays(c, diff);
}

export function weekKeys(d: Date, monday = true): string[] {
  const s = startOfWeek(d, monday);
  return Array.from({ length: 7 }, (_, i) => toKey(addDays(s, i)));
}

export function timeToMin(t?: string): number | null {
  if (!t) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(t);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function minToTime(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

export function partForTime(t?: string): DayPart {
  const m = timeToMin(t);
  if (m == null) return 'anytime';
  if (m < 12 * 60) return 'morning';
  if (m < 17 * 60) return 'afternoon';
  return 'evening';
}

/** Duration in hours between bed and wake time (crosses midnight). */
export function sleepHours(start?: string, end?: string): number | null {
  const a = timeToMin(start);
  const b = timeToMin(end);
  if (a == null || b == null) return null;
  let d = b - a;
  if (d <= 0) d += 1440;
  return Math.round((d / 60) * 100) / 100;
}

export function combine(dateKey: string, time: string): Date {
  const d = fromKey(dateKey);
  const m = timeToMin(time) ?? 9 * 60;
  d.setHours(Math.floor(m / 60), m % 60, 0, 0);
  return d;
}

export function formatDate(key: string, locale: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) {
  try {
    return fromKey(key).toLocaleDateString(locale, opts);
  } catch {
    return key;
  }
}

export function dayDiff(a: string, b: string): number {
  return Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 86400000);
}

export function greetingKey(d = new Date()): 'goodMorning' | 'goodAfternoon' | 'goodEvening' | 'goodNight' {
  const h = d.getHours();
  if (h < 5) return 'goodNight';
  if (h < 12) return 'goodMorning';
  if (h < 17) return 'goodAfternoon';
  if (h < 22) return 'goodEvening';
  return 'goodNight';
}
