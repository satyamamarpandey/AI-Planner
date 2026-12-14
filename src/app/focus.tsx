import { useKeepAwake } from 'expo-keep-awake';
import * as Notifications from 'expo-notifications';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Backdrop, Btn, Chip, IconBtn, Row, Segmented, Txt } from '../components/ui';
import { DotDigits, Ring } from '../components/widgets';
import { useT } from '../i18n';
import { nowMs, todayKey } from '../lib/date';
import { ensurePermission } from '../lib/notifications';
import { haptic, toggleTask } from '../lib/tasks';
import { useData } from '../store/data';
import { useTheme } from '../theme';

type Mode = 'focus' | 'short' | 'long';

export default function Focus() {
  useKeepAwake();
  const t = useT();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const params = useLocalSearchParams<{ taskId?: string; minutes?: string }>();
  const pomo = useData((s) => s.data!.settings.pomodoro);
  const allTasks = useData((s) => s.data!.tasks);
  const tasks = allTasks.filter((x) => !x.done && (x.date === todayKey() || !x.date || x.date < todayKey()));
  const focusToday = useData((s) => s.data!.days[todayKey()]?.focusMin ?? 0);
  const logFocus = useData((s) => s.logFocus);

  const [mode, setMode] = useState<Mode>('focus');
  const [taskId, setTaskId] = useState<string | undefined>(params.taskId || undefined);
  const [round, setRound] = useState(1);
  const custom = Number(params.minutes) || 0;
  const lengthFor = (m: Mode) => (m === 'focus' ? custom || pomo.focus : m === 'short' ? pomo.short : pomo.long) * 60;
  const [total, setTotal] = useState(lengthFor('focus'));
  const [left, setLeft] = useState(lengthFor('focus'));
  const [endAt, setEndAt] = useState<number | null>(null);
  const notifId = useRef<string | null>(null);
  const startedAt = useRef<number | null>(null);
  const task = tasks.find((x) => x.id === taskId) ?? useData.getState().data!.tasks.find((x) => x.id === taskId);

  const running = endAt != null;

  const cancelNotif = () => {
    if (notifId.current && Platform.OS !== 'web') Notifications.cancelScheduledNotificationAsync(notifId.current).catch(() => {});
    notifId.current = null;
  };

  const switchMode = (m: Mode) => {
    cancelNotif();
    setMode(m);
    setEndAt(null);
    setTotal(lengthFor(m));
    setLeft(lengthFor(m));
  };

  const start = async () => {
    haptic();
    const end = nowMs() + left * 1000;
    setEndAt(end);
    if (mode === 'focus' && startedAt.current == null) startedAt.current = nowMs();
    if (Platform.OS !== 'web' && (await ensurePermission())) {
      notifId.current = await Notifications.scheduleNotificationAsync({
        content: { title: mode === 'focus' ? '🎯 ' + t('focusDone') : '☕ ' + t('breakDone'), body: task?.title ?? '', sound: true },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(end), channelId: 'reminders' },
      });
    }
  };

  const pause = () => {
    cancelNotif();
    if (endAt) setLeft(Math.max(0, Math.round((endAt - nowMs()) / 1000)));
    setEndAt(null);
  };

  const finish = (completed: boolean) => {
    cancelNotif();
    setEndAt(null);
    if (mode === 'focus') {
      const mins = Math.round((total - (completed ? 0 : left)) / 60);
      if (mins >= 1) logFocus({ taskId, startedAt: new Date(startedAt.current ?? nowMs()).toISOString(), minutes: mins });
      startedAt.current = null;
      haptic('success');
      const next: Mode = round % pomo.rounds === 0 ? 'long' : 'short';
      setRound((r) => r + 1);
      switchMode(next);
    } else {
      switchMode('focus');
    }
  };

  // tick using wall-clock so it stays correct after backgrounding
  useEffect(() => {
    if (!endAt) return;
    const tick = () => {
      const s = Math.max(0, Math.round((endAt - nowMs()) / 1000));
      setLeft(s);
      if (s <= 0) finish(true);
    };
    tick();
    const id = setInterval(tick, 500);
    const sub = AppState.addEventListener('change', (st) => st === 'active' && tick());
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [endAt]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => cancelNotif(), []);

  const mm = String(Math.floor(left / 60)).padStart(2, '0');
  const ss = String(left % 60).padStart(2, '0');
  const modeColor = mode === 'focus' ? c.accent2 : c.good;
  const ringSize = Math.round(Math.max(160, Math.min(280, width - 40, height * 0.45)));

  return (
    <View style={{ flex: 1 }}>
      <Backdrop />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 10, paddingBottom: insets.bottom + 24, paddingLeft: insets.left + 20, paddingRight: insets.right + 20, gap: 22, alignItems: 'center', maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        <Row style={{ alignSelf: 'stretch', justifyContent: 'space-between' }}>
          <IconBtn name="chevron-down" size={20} onPress={() => { if (running) pause(); router.back(); }} label={t('close')} />
          <Txt v="caption">{t('minutesFocused', { n: focusToday })}</Txt>
        </Row>
        <View style={{ alignItems: 'center', gap: 4 }}>
          <Txt v="h1">{t('focusTitle')}</Txt>
          <Txt v="sub">{t('focusSub')}</Txt>
        </View>
        <View style={{ alignSelf: 'stretch' }}>
          <Segmented
            value={mode}
            onChange={(m) => switchMode(m)}
            options={[
              { value: 'focus', label: t('focusing') },
              { value: 'short', label: t('shortBreak') },
              { value: 'long', label: t('longBreak') },
            ]}
          />
        </View>
        <Ring value={1 - left / Math.max(1, total)} size={ringSize} stroke={ringSize < 220 ? 10 : 14} color={modeColor}>
          <View style={{ alignItems: 'center', gap: 12 }}>
            <DotDigits value={`${mm}:${ss}`} dot={6} color={c.text} />
            <Txt v="caption">{t('round', { a: ((round - 1) % pomo.rounds) + 1, b: pomo.rounds })}</Txt>
          </View>
        </Ring>
        <Row gap={12}>
          {running ? <Btn title={t('pause')} icon="pause" onPress={pause} /> : <Btn title={left < total ? t('resume') : t('start')} icon="play" onPress={start} />}
          <Btn kind="ghost" title={mode === 'focus' ? t('done') : t('skipBreak')} icon={mode === 'focus' ? 'checkmark' : 'play-skip-forward'} onPress={() => finish(mode !== 'focus' || left === 0 ? true : false)} />
          <IconBtn name="refresh" size={20} onPress={() => switchMode(mode)} label={t('reset')} />
        </Row>

        <View style={{ alignSelf: 'stretch', gap: 10 }}>
          <Txt v="label">{t('pickTask')}</Txt>
          {task ? (
            <Row style={{ justifyContent: 'space-between' }}>
              <Txt v="h3" style={{ flex: 1 }}>
                🎯 {task.title}
              </Txt>
              {!task.done ? <Btn small kind="soft" icon="checkmark-done" title={t('markDone')} onPress={() => { toggleTask(task.id); setTaskId(undefined); }} /> : null}
            </Row>
          ) : null}
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            {tasks.slice(0, 12).map((x) => (
              <Chip key={x.id} small label={x.title} active={x.id === taskId} onPress={() => setTaskId(x.id === taskId ? undefined : x.id)} />
            ))}
          </Row>
          {task?.subtasks.length ? (
            <View style={{ gap: 4 }}>
              {task.subtasks.map((s) => (
                <Txt key={s.id} v="sub" style={{ textDecorationLine: s.done ? 'line-through' : 'none' }}>
                  {s.done ? '✓' : '○'} {s.title}
                </Txt>
              ))}
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}
