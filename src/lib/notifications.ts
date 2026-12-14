import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { translate } from '../i18n';
import { useData } from '../store/data';
import { combine, timeToMin } from './date';
import type { Habit, Settings, Task } from './types';

const isWeb = Platform.OS === 'web';
const CH_REMIND = 'reminders';
const CH_NUDGE = 'nudges';
const CATEGORY = 'taskactions';

let configured = false;

export async function setupNotifications(onAction: (action: 'done' | 'snooze' | 'open', data: any) => void) {
  if (isWeb || configured) return () => {};
  configured = true;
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
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 120, 200],
      lightColor: '#c9a7ff',
    });
    await Notifications.setNotificationChannelAsync(CH_NUDGE, {
      name: 'Daily rituals & nudges',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  await refreshCategory();
  const sub = Notifications.addNotificationResponseReceivedListener((resp) => {
    const a = resp.actionIdentifier;
    const data = resp.notification.request.content.data;
    if (a === 'done') onAction('done', data);
    else if (a === 'snooze') onAction('snooze', { ...data, title: resp.notification.request.content.title, body: resp.notification.request.content.body });
    else onAction('open', data);
  });
  return () => sub.remove();
}

/** Action button labels are localized, so re-register when the language changes. */
export async function refreshCategory(lang = useData.getState().data?.settings.lang ?? 'en') {
  if (isWeb) return;
  try {
    await Notifications.setNotificationCategoryAsync(CATEGORY, [
      { identifier: 'done', buttonTitle: translate(lang, 'markDone'), options: { opensAppToForeground: false } },
      { identifier: 'snooze', buttonTitle: translate(lang, 'snooze'), options: { opensAppToForeground: false } },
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

async function at(date: Date, title: string, body: string, data: Record<string, any>, channel = CH_REMIND) {
  if (date.getTime() <= Date.now() + 5000) return null;
  return Notifications.scheduleNotificationAsync({
    content: { title, body, data, sound: true, categoryIdentifier: data.taskId ? CATEGORY : undefined },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: channel },
  });
}

async function daily(time: string, title: string, body: string, data: Record<string, any> = {}) {
  const m = timeToMin(time);
  if (m == null) return null;
  return Notifications.scheduleNotificationAsync({
    content: { title, body, data, sound: true },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: Math.floor(m / 60),
      minute: m % 60,
      channelId: CH_NUDGE,
    },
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
  const when = new Date(start.getTime() - before * 60000);
  const body =
    before > 0
      ? `${translate(lang, 'minBefore', { n: before })} · ${task.time}${task.ifThen ? `\n${task.ifThen}` : ''}`
      : `${task.time}${task.ifThen ? ` · ${task.ifThen}` : ''}`;
  const id = await at(when, task.title, body, { taskId: task.id });
  return id ? [id] : [];
}

export async function snooze(title: string, body: string, data: any, minutes = 10) {
  if (isWeb) return;
  await at(new Date(Date.now() + minutes * 60000), title, body, data);
}

export async function sendTest(lang: string) {
  if (!(await ensurePermission())) return false;
  await Notifications.scheduleNotificationAsync({
    content: { title: translate(lang, 'appName'), body: translate(lang, 'notifMorningBody') },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 2, channelId: CH_NUDGE },
  });
  return true;
}

/**
 * Recreates all recurring "ritual" notifications: morning planning, evening shutdown,
 * water breaks and habit reminders. Returns the new ids.
 */
export async function syncSystemNotifications(settings: Settings, habits: Habit[], oldIds: string[]): Promise<string[]> {
  if (isWeb) return [];
  await cancelIds(oldIds);
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return [];
  const L = settings.lang;
  const ids: (string | null)[] = [];
  if (settings.dailyNudges) {
    ids.push(await daily(settings.morningPlanTime, translate(L, 'notifMorningTitle'), translate(L, 'notifMorningBody'), { route: '/' }));
    ids.push(await daily(settings.eveningReviewTime, translate(L, 'notifReviewTitle'), translate(L, 'notifReviewBody'), { route: '/review' }));
  }
  if (settings.waterReminders) {
    for (const t of ['10:30', '12:30', '14:30', '16:30', '18:30']) {
      ids.push(await daily(t, translate(L, 'notifWaterTitle'), translate(L, 'notifWaterBody'), { route: '/' }));
    }
  }
  for (const h of habits) {
    if (h.reminderTime) {
      ids.push(await daily(h.reminderTime, `${h.emoji} ${h.title}`, h.cue || translate(L, 'notifHabitBody', { t: h.title }), { habitId: h.id }));
    }
  }
  return ids.filter((x): x is string => !!x);
}

/** Re-schedule every future task reminder (after import / language change). */
export async function rescheduleAllTasks() {
  if (isWeb) return;
  const st = useData.getState();
  const d = st.data;
  if (!d) return;
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
  for (const t of d.tasks) {
    if (!t.done && t.date && t.time && (t.remindBefore ?? -1) >= 0) {
      const ids = await scheduleTask(t, d.settings.lang);
      st.updateTask(t.id, { notifIds: ids });
    } else if (t.notifIds?.length) {
      st.updateTask(t.id, { notifIds: [] });
    }
  }
  const sys = await syncSystemNotifications(d.settings, d.habits, []);
  st.setSystemNotifIds(sys);
}
