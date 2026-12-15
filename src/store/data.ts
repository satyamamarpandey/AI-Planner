import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { create } from 'zustand';
import { addDays, addDaysKey, fromKey, partForTime, toKey, todayKey } from '../lib/date';
import { currencyFor, emptyMoney, emptySelfCare } from '../lib/life';
import { presetReminder } from '../lib/reminders';
import type {
  AppData,
  ChatMessage,
  DayLog,
  FocusSession,
  Goal,
  Habit,
  Note,
  Settings,
  SmartReminders,
  VoiceSettings,
  Supplement,
  Task,
} from '../lib/types';

export const uid = () => randomUUID();
export const nowIso = () => new Date().toISOString();
export const DATA_VERSION = 1;
const dataKey = (userId: string) => `lumora:data:${userId}`;

export function defaultSettings(lang = 'en'): Settings {
  return {
    lang,
    theme: 'dark',
    ai: { provider: 'none', model: '' },
    waterGoalMl: 2000,
    glassMl: 250,
    bottleMl: 500,
    sleepGoal: [7, 9],
    workoutsPerWeek: 3,
    stepsGoal: 7500,
    pomodoro: { focus: 25, short: 5, long: 15, rounds: 4 },
    morningPlanTime: '08:00',
    eveningReviewTime: '21:30',
    waterReminders: false,
    dailyNudges: true,
    defaultRemindBefore: 10,
    biometricLock: false,
    speakReplies: false,
    weekStartsMonday: true,
    haptics: true,
    currency: currencyFor(lang),
    voice: defaultVoice(),
    smart: defaultSmart(),
  };
}

export const defaultVoice = (): VoiceSettings => ({
  assistantName: 'Lumi',
  reminders: 'scheduled',
  windowFrom: '08:00',
  windowTo: '21:30',
  handsFree: true,
  wakeWord: false,
  briefing: false,
  briefingTime: '07:45',
  rate: 1,
});

export const defaultSmart = (): SmartReminders => ({
  bills: true,
  billTime: '09:00',
  skinAM: false,
  skinAMTime: '07:30',
  skinPM: true,
  skinPMTime: '21:45',
  groceries: true,
  shoppingDay: 6,
  shoppingTime: '10:00',
  rules: false,
  rulesTime: '20:30',
  products: true,
});

export function emptyData(lang = 'en'): AppData {
  return {
    version: DATA_VERSION,
    tasks: [],
    notes: [],
    goals: [],
    habits: [],
    supplements: [
      { id: uid(), name: 'Vitamin D', dose: '1000 IU', color: '#f6c177' },
      { id: uid(), name: 'Omega-3', dose: '1 capsule', color: '#c9b6ff' },
    ],
    days: {},
    chats: {},
    focus: [],
    settings: defaultSettings(lang),
    groceries: [],
    groceryFreq: {},
    selfcare: emptySelfCare(),
    money: emptyMoney(),
    rules: [],
    rulesLog: {},
    reminders: [],
    systemNotifIds: [],
  };
}

/** Fill any fields missing from older backups / versions. */
export function migrate(raw: Partial<AppData>, lang = 'en'): AppData {
  const base = emptyData(lang);
  return {
    ...base,
    ...raw,
    settings: {
      ...base.settings,
      ...(raw.settings ?? {}),
      ai: { ...base.settings.ai, ...(raw.settings?.ai ?? {}) },
      voice: { ...base.settings.voice, ...(raw.settings?.voice ?? {}) },
      smart: { ...base.settings.smart, ...(raw.settings?.smart ?? {}) },
      waterReminders: false,
    },
    tasks: (raw.tasks ?? []).map((t) => Object.assign({ tags: [], subtasks: [], repeat: 'none', calendar: 'personal', important: false, urgent: false, part: 'anytime' }, t)),
    supplements: raw.supplements ?? base.supplements,
    groceries: raw.groceries ?? [],
    groceryFreq: raw.groceryFreq ?? {},
    selfcare: raw.selfcare?.days?.length === 7 ? Object.assign({ log: {}, products: [] }, raw.selfcare) : base.selfcare,
    money: { ...base.money, ...(raw.money ?? {}) },
    rules: raw.rules ?? [],
    rulesLog: raw.rulesLog ?? {},
    // The old on/off "water reminders" switch becomes a real, editable reminder.
    reminders: raw.reminders ?? (raw.settings?.waterReminders ? [presetReminder('water')] : []),
    version: DATA_VERSION,
  } as AppData;
}

export type NewTask = Partial<Task> & { title: string };

interface DataState {
  userId: string | null;
  data: AppData | null;
  load: (userId: string, lang?: string) => Promise<void>;
  unload: () => void;
  replaceAll: (d: AppData) => void;
  wipe: () => Promise<void>;
  /** generic immutable update for feature modules */
  mutate: (fn: (d: AppData) => AppData) => void;
  // tasks
  addTask: (t: NewTask) => Task;
  updateTask: (id: string, patch: Partial<Task>) => void;
  toggleTask: (id: string) => Task | undefined;
  deleteTask: (id: string) => void;
  // notes
  upsertNote: (n: Partial<Note> & { id?: string }) => Note;
  deleteNote: (id: string) => void;
  // goals
  upsertGoal: (g: Partial<Goal> & { title: string }) => Goal;
  deleteGoal: (id: string) => void;
  // habits
  upsertHabit: (h: Partial<Habit> & { title: string }) => Habit;
  toggleHabit: (id: string, day?: string) => void;
  deleteHabit: (id: string) => void;
  // day logs
  updateDay: (day: string, patch: Partial<DayLog> | ((d: DayLog) => Partial<DayLog>)) => void;
  setSupplements: (s: Supplement[]) => void;
  // chat
  pushChat: (coach: string, m: Omit<ChatMessage, 'id' | 'at'>) => ChatMessage;
  clearChat: (coach: string) => void;
  // focus
  logFocus: (s: Omit<FocusSession, 'id'>) => void;
  // settings
  setSettings: (patch: Partial<Settings>) => void;
  setSystemNotifIds: (ids: string[]) => void;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleSave(userId: string | null, data: AppData | null) {
  if (!userId || !data) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    AsyncStorage.setItem(dataKey(userId), JSON.stringify(data)).catch(() => {});
  }, 350);
}

export const useData = create<DataState>((set, get) => {
  /** immutable update helper that also persists */
  const mutate = (fn: (d: AppData) => AppData) => {
    const { data, userId } = get();
    if (!data) return;
    const next = fn(data);
    set({ data: next });
    scheduleSave(userId, next);
  };

  return {
    userId: null,
    data: null,

    load: async (userId, lang) => {
      const raw = await AsyncStorage.getItem(dataKey(userId));
      const data = raw ? migrate(JSON.parse(raw), lang) : emptyData(lang);
      set({ userId, data });
      if (!raw) scheduleSave(userId, data);
    },
    unload: () => set({ userId: null, data: null }),
    mutate: (fn) => mutate(fn),
    replaceAll: (d) => mutate(() => migrate(d)),
    wipe: async () => {
      // A pending debounced save would otherwise re-create the data we are deleting.
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = null;
      const { userId } = get();
      if (userId) await AsyncStorage.removeItem(dataKey(userId));
      set({ data: null, userId: null });
    },

    addTask: (t) => {
      const task: Task = {
        id: uid(),
        date: todayKey(),
        part: partForTime(t.time),
        calendar: 'personal',
        important: false,
        urgent: false,
        done: false,
        repeat: 'none',
        tags: [],
        subtasks: [],
        createdAt: nowIso(),
        ...t,
      };
      if (t.time && !t.part) task.part = partForTime(t.time);
      mutate((d) => ({ ...d, tasks: [...d.tasks, task] }));
      return task;
    },
    updateTask: (id, patch) =>
      mutate((d) => ({
        ...d,
        tasks: d.tasks.map((t) => {
          if (t.id !== id) return t;
          const next = { ...t, ...patch };
          // Time changed and the part of day was not explicitly changed too → follow the new time.
          if ('time' in patch && patch.time !== t.time && (patch.part === undefined || patch.part === t.part)) next.part = partForTime(patch.time);
          if (patch.date && t.date && patch.date > t.date && !t.done) next.postponed = (t.postponed ?? 0) + 1;
          return next;
        }),
      })),
    toggleTask: (id) => {
      let result: Task | undefined;
      mutate((d) => {
        const tasks = [...d.tasks];
        const i = tasks.findIndex((t) => t.id === id);
        if (i < 0) return d;
        const t = tasks[i];
        const done = !t.done;
        tasks[i] = { ...t, done, doneAt: done ? nowIso() : undefined };
        result = tasks[i];
        // Completing a repeating task spawns the next occurrence.
        if (done && t.repeat !== 'none' && t.date) {
          // Skip occurrences already in the past (completing an overdue repeat must not spawn another overdue task).
          const anchor = t.repeatDay ?? fromKey(t.date).getDate();
          const today = todayKey();
          let next = nextOccurrence(t.date, t.repeat, anchor);
          for (let guard = 0; next < today && guard < 1000; guard++) next = nextOccurrence(next, t.repeat, anchor);
          const exists = tasks.some((x) => x.title === t.title && x.date === next && !x.done);
          if (!exists) {
            tasks.push({
              ...t,
              id: uid(),
              date: next,
              repeatDay: t.repeat === 'monthly' ? anchor : t.repeatDay,
              done: false,
              doneAt: undefined,
              notifIds: undefined,
              subtasks: t.subtasks.map((s) => ({ ...s, id: uid(), done: false })),
              createdAt: nowIso(),
              postponed: 0,
            });
          }
        }
        return { ...d, tasks };
      });
      return result;
    },
    deleteTask: (id) => mutate((d) => ({ ...d, tasks: d.tasks.filter((t) => t.id !== id) })),

    upsertNote: (n) => {
      const existing = n.id ? get().data?.notes.find((x) => x.id === n.id) : undefined;
      const note: Note = existing
        ? { ...existing, ...n, updatedAt: nowIso() }
        : { title: '', body: '', pinned: false, tags: [], createdAt: nowIso(), updatedAt: nowIso(), ...n, id: n.id || uid() } as Note;
      mutate((d) => ({ ...d, notes: existing ? d.notes.map((x) => (x.id === note.id ? note : x)) : [note, ...d.notes] }));
      return note;
    },
    deleteNote: (id) => mutate((d) => ({ ...d, notes: d.notes.filter((n) => n.id !== id) })),

    upsertGoal: (g) => {
      const existing = g.id ? get().data?.goals.find((x) => x.id === g.id) : undefined;
      const goal: Goal = existing ? { ...existing, ...g } : { area: 'other', milestones: [], createdAt: nowIso(), ...g, id: g.id || uid() };
      mutate((d) => ({ ...d, goals: existing ? d.goals.map((x) => (x.id === goal.id ? goal : x)) : [...d.goals, goal] }));
      return goal;
    },
    deleteGoal: (id) =>
      mutate((d) => ({
        ...d,
        goals: d.goals.filter((g) => g.id !== id),
        tasks: d.tasks.map((t) => (t.goalId === id ? { ...t, goalId: undefined } : t)),
      })),

    upsertHabit: (h) => {
      const existing = h.id ? get().data?.habits.find((x) => x.id === h.id) : undefined;
      const habit: Habit = existing
        ? { ...existing, ...h }
        : { emoji: '✨', targetPerWeek: 7, log: [], createdAt: nowIso(), ...h, id: h.id || uid() };
      mutate((d) => ({ ...d, habits: existing ? d.habits.map((x) => (x.id === habit.id ? habit : x)) : [...d.habits, habit] }));
      return habit;
    },
    toggleHabit: (id, day = todayKey()) =>
      mutate((d) => ({
        ...d,
        habits: d.habits.map((h) =>
          h.id !== id ? h : { ...h, log: h.log.includes(day) ? h.log.filter((x) => x !== day) : [...h.log, day].sort() },
        ),
      })),
    deleteHabit: (id) =>
      mutate((d) => ({
        ...d,
        habits: d.habits.filter((h) => h.id !== id),
        settings: d.settings.habitOfWeekId === id ? { ...d.settings, habitOfWeekId: undefined } : d.settings,
      })),

    updateDay: (day, patch) =>
      mutate((d) => {
        const cur = d.days[day] ?? {};
        const p = typeof patch === 'function' ? patch(cur) : patch;
        return { ...d, days: { ...d.days, [day]: { ...cur, ...p } } };
      }),
    setSupplements: (s) => mutate((d) => ({ ...d, supplements: s })),

    pushChat: (coach, m) => {
      const msg: ChatMessage = { ...m, id: uid(), at: nowIso() };
      mutate((d) => ({ ...d, chats: { ...d.chats, [coach]: [...(d.chats[coach] ?? []), msg].slice(-200) } }));
      return msg;
    },
    clearChat: (coach) => mutate((d) => ({ ...d, chats: { ...d.chats, [coach]: [] } })),

    logFocus: (s) =>
      mutate((d) => {
        const day = toKey(new Date(s.startedAt));
        const cur = d.days[day] ?? {};
        return {
          ...d,
          focus: [...d.focus, { ...s, id: uid() }].slice(-2000),
          days: { ...d.days, [day]: { ...cur, focusMin: (cur.focusMin ?? 0) + s.minutes } },
        };
      }),

    setSettings: (patch) =>
      mutate((d) => {
        const next = { ...d.settings, ...patch };
        // Follow the language's currency until the user picks one themselves.
        if (patch.lang && !patch.currency && d.settings.currency === currencyFor(d.settings.lang)) next.currency = currencyFor(patch.lang);
        return { ...d, settings: next };
      }),
    setSystemNotifIds: (ids) => mutate((d) => ({ ...d, systemNotifIds: ids })),
  };
});

export function nextOccurrence(date: string, repeat: Task['repeat'], anchorDay?: number): string {
  const d = fromKey(date);
  switch (repeat) {
    case 'daily':
      return addDaysKey(date, 1);
    case 'weekdays': {
      let n = addDays(d, 1);
      while (n.getDay() === 0 || n.getDay() === 6) n = addDays(n, 1);
      return toKey(n);
    }
    case 'weekly':
      return addDaysKey(date, 7);
    case 'monthly': {
      // Never overflow (Jan 31 + 1 month must be Feb 28, not Mar 3) and keep the anchor day.
      const day = anchorDay ?? d.getDate();
      const n = new Date(d.getFullYear(), d.getMonth() + 1, 1);
      const last = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate();
      n.setDate(Math.min(day, last));
      return toKey(n);
    }
    default:
      return date;
  }
}

/** Convenience selector hooks */
export const useSettings = () => useData((s) => s.data!.settings);

/** Stable fallbacks for selectors — returning a fresh {} / [] from a selector causes infinite re-renders. */
export const EMPTY_DAY: Readonly<DayLog> = Object.freeze({});
export const EMPTY_LIST: readonly never[] = Object.freeze([]) as readonly never[];
