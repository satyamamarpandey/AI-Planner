/** Repeating personal reminders (water breaks, stretch breaks, medicine…). Pure helpers, no store access. */
import { randomUUID } from 'expo-crypto';
import { timeToMin } from './date';
import type { Reminder, ReminderKind } from './types';

export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
export const WEEKDAYS_ONLY = [1, 2, 3, 4, 5];

type Preset = Omit<Reminder, 'id' | 'createdAt' | 'enabled' | 'title'>;
export const PRESETS: Record<ReminderKind, Preset> = {
  water: { kind: 'water', emoji: '💧', mode: 'every', everyMin: 120, from: '09:00', until: '21:00', times: [], days: ALL_DAYS },
  stretch: { kind: 'stretch', emoji: '🧘', mode: 'every', everyMin: 60, from: '10:00', until: '18:00', times: [], days: WEEKDAYS_ONLY },
  eyes: { kind: 'eyes', emoji: '👀', mode: 'every', everyMin: 45, from: '10:00', until: '18:00', times: [], days: WEEKDAYS_ONLY },
  medicine: { kind: 'medicine', emoji: '💊', mode: 'times', everyMin: 120, from: '09:00', until: '21:00', times: ['09:00', '21:00'], days: ALL_DAYS },
  walk: { kind: 'walk', emoji: '🚶', mode: 'times', everyMin: 120, from: '09:00', until: '21:00', times: ['18:30'], days: ALL_DAYS },
  winddown: { kind: 'winddown', emoji: '🌙', mode: 'times', everyMin: 120, from: '09:00', until: '21:00', times: ['22:30'], days: ALL_DAYS },
  custom: { kind: 'custom', emoji: '🔔', mode: 'times', everyMin: 60, from: '09:00', until: '21:00', times: ['09:00'], days: ALL_DAYS },
};

/** A new reminder from a preset. An empty title means "show the preset's name in the user's language". */
export function presetReminder(kind: ReminderKind, patch: Partial<Reminder> = {}): Reminder {
  return { ...PRESETS[kind], id: randomUUID(), title: '', enabled: true, createdAt: new Date().toISOString(), ...patch };
}

export const EVERY_OPTIONS = [30, 45, 60, 90, 120, 180, 240];

const fmt = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Times of day this reminder fires, sorted and de-duplicated. A window that ends before it starts runs past midnight. */
export function reminderTimes(r: Pick<Reminder, 'mode' | 'everyMin' | 'from' | 'until' | 'times'>): string[] {
  if (r.mode === 'times') {
    return [...new Set(r.times.filter((x) => timeToMin(x) != null))].sort();
  }
  const a = timeToMin(r.from);
  let b = timeToMin(r.until);
  const step = Math.max(15, Math.round(r.everyMin || 60));
  if (a == null || b == null) return [];
  if (b < a) b += 24 * 60;
  const out: string[] = [];
  for (let m = a; m <= b && out.length < 48; m += step) out.push(fmt(m % (24 * 60)));
  return [...new Set(out)].sort();
}

/** Next time this reminder will go off (or null when it is off / has no times). */
export function nextReminderAt(r: Reminder, now = new Date()): Date | null {
  if (!r.enabled) return null;
  const times = reminderTimes(r);
  if (!times.length || !r.days.length) return null;
  for (let add = 0; add < 8; add++) {
    const day = new Date(now);
    day.setDate(now.getDate() + add);
    if (!r.days.includes(day.getDay())) continue;
    for (const t of times) {
      const [h, m] = t.split(':').map(Number);
      const at = new Date(day);
      at.setHours(h, m, 0, 0);
      if (at.getTime() > now.getTime()) return at;
    }
  }
  return null;
}

/** How many notifications per week this reminder needs (for platform limits). */
export const weeklyCount = (r: Reminder) => (r.enabled ? reminderTimes(r).length * (r.days.length || 0) : 0);

/** "Every 2 h" / "1 h 30 min" style label for an interval in minutes. */
export function intervalLabel(min: number, hourWord = 'h', minWord = 'min') {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h ? `${h} ${hourWord}` : '', m ? `${m} ${minWord}` : ''].filter(Boolean).join(' ');
}
