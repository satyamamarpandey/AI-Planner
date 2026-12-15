import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { translate, type TKey } from '../i18n';
import { useData } from '../store/data';
import { combine, fromKey, timeToMin, toKey } from './date';
import { fmtMoney, productStatus } from './life';
import { reminderTimes } from './reminders';
import type { Reminder, Settings, Task, VoiceSettings } from './types';

const isWeb = Platform.OS === 'web';
const CH_REMIND = 'reminders';
const CH_NUDGE = 'nudges';
const CH_LIFE = 'life';
const CATEGORY = 'taskactions';
/** iOS keeps only the 64 soonest pending notifications. Leave room for recurring ones. */
const MAX_TASK_REMINDERS = Platform.OS === 'ios' ? 24 : 150;

export type NotifAction = 'done' | 'snooze' | 'open';
export type NotifHandler = (action: NotifAction, data: any, content: { title: string; body: string }) => void;

let channelsReady: Promise<void> | null = null;

/** Channels, foreground presentation and action buttons. Safe to call many times. */
function ensureChannels() {
  if (isWeb) return Promise.resolve();
  if (!channelsReady) {
    channelsReady = (async () => {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync(CH_REMIND, {
          name: 'Task reminders',
          // eslint-disable-next-line import/namespace -- enum exists at runtime; resolver cannot see it
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 200, 120, 200],
          lightColor: '#c9a7ff',
        });
        await Notifications.setNotificationChannelAsync(CH_NUDGE, {
          name: 'Daily rituals & nudges',
          // eslint-disable-next-line import/namespace -- enum exists at runtime; resolver cannot see it
          importance: Notifications.AndroidImportance.DEFAULT,
        });
        await Notifications.setNotificationChannelAsync(CH_LIFE, {
          name: 'Bills, skincare, groceries & rules',
          // eslint-disable-next-line import/namespace -- enum exists at runtime; resolver cannot see it
          importance: Notifications.AndroidImportance.DEFAULT,
        });
      }
      await refreshCategory();
    })().catch(() => {});
  }
  return channelsReady;
}

/**
 * Listens for taps and action buttons. The listener is attached synchronously so a tap that
 * launched the app is not missed; call `consumeLaunchResponse` once the app is ready for it.
 */
export function setupNotifications(onAction: NotifHandler, onReceived?: (n: Notifications.Notification) => void) {
  if (isWeb) return () => {};
  const sub = Notifications.addNotificationResponseReceivedListener((resp) => handleResponse(resp, onAction));
  const sub2 = onReceived ? Notifications.addNotificationReceivedListener(onReceived) : null;
  ensureChannels();
  return () => {
    sub.remove();
    sub2?.remove();
  };
}

let lastHandled = '';
function handleResponse(resp: Notifications.NotificationResponse, onAction: NotifHandler) {
  const key = `${resp.notification.request.identifier}:${resp.actionIdentifier}:${resp.notification.date}`;
  if (key === lastHandled) return;
  lastHandled = key;
  const a = resp.actionIdentifier;
  const c = resp.notification.request.content;
  const content = { title: c.title ?? '', body: c.body ?? '' };
  const data = c.data ?? {};
  if (a === 'done') onAction('done', data, content);
  else if (a === 'snooze') onAction('snooze', data, content);
  else onAction('open', data, content);
}

/** Handle the notification tap that launched the app (from a killed state). */
export function consumeLaunchResponse(onAction: NotifHandler) {
  if (isWeb) return;
  try {
    const resp = Notifications.getLastNotificationResponse();
    if (resp) {
      handleResponse(resp, onAction);
      Notifications.clearLastNotificationResponse();
    }
  } catch {}
}

/** Action button labels are localized, so re-register when the language changes. */
export async function refreshCategory(lang = useData.getState().data?.settings.lang ?? 'en') {
  if (isWeb) return;
  try {
    // opensAppToForeground: when false, iOS/Android never deliver the action to a killed app,
    // so "Mark done" would silently do nothing. Opening the app makes both buttons reliable.
    await Notifications.setNotificationCategoryAsync(CATEGORY, [
      { identifier: 'done', buttonTitle: translate(lang, 'markDone'), options: { opensAppToForeground: true } },
      { identifier: 'snooze', buttonTitle: translate(lang, 'snooze'), options: { opensAppToForeground: true } },
    ]);
  } catch {}
}

export async function ensurePermission(): Promise<boolean> {
  if (isWeb) return false;
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  if (!cur.canAskAgain) return false;
  const req = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: true, allowBadge: false },
  });
  return req.granted;
}

/** Android 12+: exact alarms make reminders fire on the minute (Android 14 denies them by default). */
export async function exactAlarmsGranted(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    return (await Notifications.getExactAlarmPermissionsAsync()).granted;
  } catch {
    return true;
  }
}
export async function requestExactAlarms(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    return (await Notifications.requestExactAlarmPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

async function at(date: Date, title: string, body: string, data: Record<string, any>, channel = CH_REMIND) {
  if (date.getTime() <= Date.now() + 5000) return null;
  await ensureChannels();
  return Notifications.scheduleNotificationAsync({
    content: { title, body, data, sound: true, categoryIdentifier: data.taskId ? CATEGORY : undefined },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: channel },
  });
}

const hm = (time: string) => {
  const m = timeToMin(time);
  return m == null ? null : { hour: Math.floor(m / 60), minute: m % 60 };
};

async function daily(time: string, title: string, body: string, data: Record<string, any> = {}, channelId = CH_NUDGE) {
  const t = hm(time);
  if (!t) return null;
  return Notifications.scheduleNotificationAsync({
    content: { title, body, data: { kind: 'system', ...data }, sound: true, categoryIdentifier: data.reminderId ? CATEGORY : undefined },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, ...t, channelId },
  });
}

/** weekday: JS 0 = Sunday. */
async function weekly(weekday: number, time: string, title: string, body: string, data: Record<string, any> = {}, channelId = CH_LIFE) {
  const t = hm(time);
  if (!t) return null;
  return Notifications.scheduleNotificationAsync({
    content: { title, body, data: { kind: 'system', ...data }, sound: true, categoryIdentifier: data.reminderId ? CATEGORY : undefined },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: weekday + 1, ...t, channelId },
  });
}

async function monthly(day: number, time: string, title: string, body: string, data: Record<string, any> = {}) {
  const t = hm(time);
  if (!t) return null;
  return Notifications.scheduleNotificationAsync({
    content: { title, body, data: { kind: 'system', ...data }, sound: true },
    // Day 29–31 does not exist in every month; the 28th always does.
    trigger: { type: Notifications.SchedulableTriggerInputTypes.MONTHLY, day: Math.min(28, Math.max(1, day)), ...t, channelId: CH_LIFE },
  });
}

export async function cancelIds(ids?: string[]) {
  if (isWeb || !ids?.length) return;
  await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
}

/** Schedules the reminder for one task. Returns notification ids. */
export async function scheduleTask(task: Task, lang: string): Promise<string[]> {
  if (isWeb || task.done || !task.date || !task.time) return [];
  const before = task.remindBefore ?? -1;
  if (before < 0) return [];
  if (!(await ensurePermission())) return [];
  const start = combine(task.date, task.time);
  let when = new Date(start.getTime() - before * 60000);
  let lead = before;
  // The lead time already passed but the task has not started: remind at the start instead.
  if (when.getTime() <= Date.now() + 5000 && start.getTime() > Date.now() + 5000) {
    when = start;
    lead = 0;
  }
  const body =
    lead > 0
      ? `${translate(lang, 'minBefore', { n: lead })} · ${task.time}${task.ifThen ? `\n${task.ifThen}` : ''}`
      : `${task.time}${task.ifThen ? ` · ${task.ifThen}` : ''}`;
  const id = await at(when, task.title, body, { taskId: task.id, kind: 'task' });
  return id ? [id] : [];
}

export async function snooze(title: string, body: string, data: any, minutes = 10): Promise<string | null> {
  if (isWeb) return null;
  return at(new Date(Date.now() + minutes * 60000), title, body, data);
}

export async function sendTest(lang: string) {
  if (!(await ensurePermission())) return false;
  await ensureChannels();
  await Notifications.scheduleNotificationAsync({
    content: { title: translate(lang, 'appName'), body: translate(lang, 'notifMorningBody'), data: { kind: 'test' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 2, channelId: CH_NUDGE },
  });
  return true;
}

// ---------- Spoken reminders ----------
/** Whether reminders may be read aloud right now. */
export function voiceAllowedNow(v: VoiceSettings | undefined, now = new Date()): boolean {
  if (!v || v.reminders === 'off') return false;
  if (v.reminders === 'always') return true;
  const from = timeToMin(v.windowFrom);
  const to = timeToMin(v.windowTo);
  if (from == null || to == null) return true;
  const m = now.getHours() * 60 + now.getMinutes();
  return from <= to ? m >= from && m <= to : m >= from || m <= to; // window may cross midnight
}

/** What to say for a reminder notification. */
export function spokenReminder(lang: string, title: string, body: string) {
  return `${translate(lang, 'reminder')}: ${title}. ${body.split('\n')[0]}`;
}

// ---------- Recurring & smart reminders ----------
function lifeReminders(settings: Settings) {
  const d = useData.getState().data!;
  const L = settings.lang;
  const s = settings.smart;
  const cur = settings.currency || '$';
  const jobs: Promise<string | null>[] = [];

  if (s.bills) {
    for (const b of d.money.bills) {
      const body = translate(L, 'nBillBody', { amount: fmtMoney(b.amount, cur) });
      jobs.push(monthly(b.dueDay, s.billTime, translate(L, 'nBillToday', { name: b.name }), body, { route: '/money', billId: b.id }));
      if (b.dueDay > 1) jobs.push(monthly(b.dueDay - 1, '19:00', translate(L, 'nBillTomorrow', { name: b.name }), body, { route: '/money', billId: b.id }));
    }
  }
  if (s.skinAM) {
    const steps = d.selfcare.days[new Date().getDay()].morning.map((x) => x.name).join(' → ');
    jobs.push(daily(s.skinAMTime, translate(L, 'nSkinAMTitle'), translate(L, 'nSkinBody', { steps }), { route: '/selfcare' }, CH_LIFE));
  }
  if (s.skinPM) {
    // One weekly reminder per weekday so each night says its own plan ("Tonight: Retinol night").
    d.selfcare.days.forEach((day, wd) => {
      if (!day.night.length) return;
      jobs.push(weekly(wd, s.skinPMTime, translate(L, 'nSkinPMTitle', { label: day.label }), translate(L, 'nSkinBody', { steps: day.night.map((x) => x.name).join(' → ') }), { route: '/selfcare' }));
    });
  }
  if (s.groceries) {
    const open = d.groceries.filter((g) => !g.done);
    if (open.length) {
      jobs.push(
        weekly(s.shoppingDay, s.shoppingTime, translate(L, 'nGroceryTitle'), translate(L, 'nGroceryBody', { n: open.length, list: open.slice(0, 6).map((g) => g.name).join(', ') }), {
          route: '/groceries',
        }),
      );
    }
  }
  if (s.rules && d.rules.length) {
    jobs.push(daily(s.rulesTime, translate(L, 'nRulesTitle'), d.rules.slice(0, 4).map((r) => `${r.emoji} ${r.text}`).join('\n'), { route: '/rules' }, CH_LIFE));
  }
  if (s.products) {
    for (const p of d.selfcare.products) {
      if (!p.openedOn || !p.useWithinMonths) continue;
      const exp = fromKey(p.openedOn);
      exp.setMonth(exp.getMonth() + p.useWithinMonths);
      const when = new Date(exp.getTime() - 7 * 86400000);
      when.setHours(10, 0, 0, 0);
      if (productStatus(p) !== 'expired') {
        jobs.push(at(when, translate(L, 'nProductTitle', { name: p.name }), translate(L, 'nProductBody', { d: p.openedOn }), { route: '/selfcare', kind: 'system' }, CH_LIFE));
      }
    }
  }
  return jobs;
}

async function cancelByKind(kinds: string[]) {
  const all = await Notifications.getAllScheduledNotificationsAsync().catch(() => [] as Notifications.NotificationRequest[]);
  await Promise.all(
    all
      .filter((n) => kinds.includes(String((n.content.data as any)?.kind ?? (((n.content.data as any)?.taskId ? 'task' : 'system') as string))))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {})),
  );
}

/**
 * Recreates every recurring reminder: morning planning, evening shutdown, water, habits,
 * spoken briefing, bills, skincare, shopping day, rules and product expiry.
 * Runs are serialised so concurrent callers never leave duplicate schedules behind.
 */
let chain: Promise<unknown> = Promise.resolve();
export function syncSystemNotifications(): Promise<string[]> {
  const run = chain.then(async () => {
    if (isWeb) return [];
    const st = useData.getState();
    const d = st.data;
    if (!d) return [];
    await cancelIds(d.systemNotifIds);
    await cancelByKind(['system']);
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) {
      st.setSystemNotifIds([]);
      return [];
    }
    await ensureChannels();
    const settings = d.settings;
    const L = settings.lang;
    const jobs: Promise<string | null>[] = [];
    if (settings.dailyNudges) {
      jobs.push(daily(settings.morningPlanTime, translate(L, 'notifMorningTitle'), translate(L, 'notifMorningBody'), { route: '/' }));
      jobs.push(daily(settings.eveningReviewTime, translate(L, 'notifReviewTitle'), translate(L, 'notifReviewBody'), { route: '/review' }));
    }
    if (settings.waterReminders) {
      for (const t of ['10:30', '12:30', '14:30', '16:30', '18:30']) jobs.push(daily(t, translate(L, 'notifWaterTitle'), translate(L, 'notifWaterBody'), { route: '/' }));
    }
    for (const h of d.habits) {
      if (h.reminderTime) jobs.push(daily(h.reminderTime, `${h.emoji} ${h.title}`, h.cue || translate(L, 'notifHabitBody', { t: h.title }), { habitId: h.id }));
    }
    if (settings.voice?.briefing) {
      jobs.push(daily(settings.voice.briefingTime, translate(L, 'nBriefingTitle'), translate(L, 'nBriefingBody'), { jarvis: 'briefing' }));
    }
    if (settings.smart) jobs.push(...lifeReminders(settings));
    jobs.push(...reminderJobs(d.reminders ?? [], L));
    const ids = (await Promise.all(jobs.map((j) => j.catch(() => null)))).filter((x): x is string => !!x);
    useData.getState().setSystemNotifIds(ids);
    return ids;
  });
  chain = run.catch(() => {});
  return run;
}

/** iOS keeps only 64 pending notifications in total; leave room for tasks and the rest. */
const REMINDER_BUDGET = Platform.OS === 'ios' ? 28 : 400;

export const reminderTitle = (r: Reminder, lang: string) => `${r.emoji} ${r.title || translate(lang, `rk_${r.kind}` as TKey)}`;

function reminderJobs(list: Reminder[], L: string) {
  const jobs: Promise<string | null>[] = [];
  let budget = REMINDER_BUDGET;
  for (const r of list) {
    if (!r.enabled || !r.days.length) continue;
    let times = reminderTimes(r);
    const everyDay = r.days.length === 7;
    const cost = (n: number) => n * (everyDay ? 1 : r.days.length);
    // Over the iOS limit: keep every other slot rather than dropping whole reminders.
    while (times.length > 1 && cost(times.length) > budget) times = times.filter((_, i) => i % 2 === 0);
    if (cost(times.length) > budget) continue;
    budget -= cost(times.length);
    const title = reminderTitle(r, L);
    const body = translate(L, `rkBody_${r.kind}` as TKey);
    const data = { reminderId: r.id, rkind: r.kind };
    for (const time of times) {
      if (everyDay) jobs.push(daily(time, title, body, data, CH_REMIND));
      else for (const day of r.days) jobs.push(weekly(day, time, title, body, data, CH_REMIND));
    }
  }
  return jobs;
}

let syncTimer: ReturnType<typeof setTimeout> | null = null;
/** Debounced sync for frequent changes (editing bills, groceries, routine…). */
export function requestSync(delay = 1500) {
  if (isWeb) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    syncSystemNotifications().catch(() => {});
  }, delay);
}

/**
 * Re-schedule task reminders: the soonest ones get a notification (iOS keeps only 64 pending),
 * the rest are scheduled later as earlier ones fire. Safe to call on every app start.
 */
let taskChain: Promise<unknown> = Promise.resolve();
export function rescheduleAllTasks(): Promise<void> {
  const run = taskChain.then(async () => {
    if (isWeb) return;
    const st = useData.getState();
    const d = st.data;
    if (!d) return;
    // Never prompt for permission from a background top-up.
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    await cancelByKind(['task']);
    const upcoming = d.tasks
      .filter((t) => !t.done && t.date && t.time && t.date >= toKey(new Date(Date.now() - 86400000)) && (t.remindBefore ?? -1) >= 0)
      .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
    const keep = new Set(upcoming.slice(0, MAX_TASK_REMINDERS).map((t) => t.id));
    for (const t of d.tasks) {
      if (keep.has(t.id)) {
        const ids = await scheduleTask(t, d.settings.lang);
        st.updateTask(t.id, { notifIds: ids });
      } else if (t.notifIds?.length) {
        st.updateTask(t.id, { notifIds: [] });
      }
    }
  });
  taskChain = run.catch(() => {});
  return run;
}

/** Remove every scheduled notification (sign out, account deletion). */
export async function cancelEverything() {
  if (isWeb) return;
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
}
