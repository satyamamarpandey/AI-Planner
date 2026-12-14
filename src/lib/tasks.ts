/**
 * Task operations with side effects (reminders, haptics) on top of the pure store.
 * Screens should use these instead of calling the store directly.
 */
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { useData, type NewTask } from '../store/data';
import { cancelIds, scheduleTask } from './notifications';
import type { Task } from './types';

const st = () => useData.getState();
const lang = () => st().data?.settings.lang ?? 'en';

export function haptic(kind: 'light' | 'success' | 'warning' = 'light') {
  if (Platform.OS === 'web' || !st().data?.settings.haptics) return;
  if (kind === 'light') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  else Haptics.notificationAsync(kind === 'success' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => {});
}

async function reschedule(task: Task) {
  await cancelIds(task.notifIds);
  const ids = await scheduleTask(task, lang());
  st().updateTask(task.id, { notifIds: ids });
}

export function createTask(input: NewTask): Task {
  const settings = st().data?.settings;
  const withDefault: NewTask = {
    ...input,
    remindBefore: input.remindBefore ?? (input.time ? settings?.defaultRemindBefore ?? 10 : -1),
  };
  const task = st().addTask(withDefault);
  if (task.time && task.date) reschedule(task).catch(() => {});
  return task;
}

export function editTask(id: string, patch: Partial<Task>) {
  st().updateTask(id, patch);
  const task = st().data?.tasks.find((t) => t.id === id);
  if (task && ('date' in patch || 'time' in patch || 'remindBefore' in patch || 'title' in patch || 'done' in patch)) {
    reschedule(task).catch(() => {});
  }
}

export function toggleTask(id: string) {
  const before = st().data?.tasks.length ?? 0;
  const t = st().toggleTask(id);
  if (!t) return;
  haptic(t.done ? 'success' : 'light');
  if (t.done) cancelIds(t.notifIds).catch(() => {});
  else reschedule(t).catch(() => {});
  // A repeating task may have spawned its next occurrence — schedule it.
  const tasks = st().data?.tasks ?? [];
  if (tasks.length > before) reschedule(tasks[tasks.length - 1]).catch(() => {});
}

export function removeTask(id: string) {
  const t = st().data?.tasks.find((x) => x.id === id);
  if (t) cancelIds(t.notifIds).catch(() => {});
  st().deleteTask(id);
}

/** Sort: MIT first, then by time, then Eisenhower priority. */
export function sortTasks(a: Task, b: Task) {
  if (a.done !== b.done) return a.done ? 1 : -1;
  if (!!a.mit !== !!b.mit) return a.mit ? -1 : 1;
  if (a.time && b.time) return a.time.localeCompare(b.time);
  if (a.time) return -1;
  if (b.time) return 1;
  const pa = (a.important ? 2 : 0) + (a.urgent ? 1 : 0);
  const pb = (b.important ? 2 : 0) + (b.urgent ? 1 : 0);
  return pb - pa;
}
