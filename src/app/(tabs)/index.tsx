import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { QuickAdd, TaskRow } from '../../components/tasks';
import { Btn, Chip, Empty, Glass, IconBtn, Row, SectionHeader, Screen, Txt } from '../../components/ui';
import { HabitOfWeekCard, MindCard, MoveCard, SleepCard, SugarCard, SupplementsCard, WaterCard } from '../../components/wellness';
import { Ring } from '../../components/widgets';
import { useT } from '../../i18n';
import { askCoach, hasAI, PROMPTS } from '../../lib/assistant';
import { addDaysKey, formatDate, greetingKey, todayKey } from '../../lib/date';
import { editTask, sortTasks } from '../../lib/tasks';
import type { DayPart, Task } from '../../lib/types';
import { useAuth } from '../../store/auth';
import { useData } from '../../store/data';
import { toast, useUI } from '../../store/ui';
import { useTheme } from '../../theme';
import { LifeGlance } from '../../components/LifeGlance';

const PARTS: { key: DayPart; emoji: string }[] = [
  { key: 'morning', emoji: '🌅' },
  { key: 'afternoon', emoji: '☀️' },
  { key: 'evening', emoji: '🌙' },
  { key: 'anytime', emoji: '✨' },
];

/** Consecutive days (ending today or yesterday) with at least one completed task. */
function useStreak(tasks: Task[]) {
  return useMemo(() => {
    const doneDays = new Set(tasks.filter((t) => t.done && t.doneAt).map((t) => t.doneAt!.slice(0, 10)));
    const local = new Set(tasks.filter((t) => t.done && t.date).map((t) => t.date!));
    const has = (k: string) => doneDays.has(k) || local.has(k);
    let k = todayKey();
    if (!has(k)) k = addDaysKey(k, -1);
    let n = 0;
    while (has(k)) {
      n++;
      k = addDaysKey(k, -1);
    }
    return n;
  }, [tasks]);
}

export default function Today() {
  const t = useT();
  const c = useTheme();
  const { width } = useWindowDimensions();
  const user = useAuth((s) => s.user);
  const tasks = useData((s) => s.data!.tasks);
  const theme = useData((s) => s.data!.settings.theme);
  const setSettings = useData((s) => s.setSettings);
  const openEditor = useUI((s) => s.openEditor);
  const [showDone, setShowDone] = useState(false);
  const [planning, setPlanning] = useState(false);
  const today = todayKey();
  const streak = useStreak(tasks);

  const todays = tasks.filter((x) => x.date === today).sort(sortTasks);
  const open = todays.filter((x) => !x.done);
  const done = todays.filter((x) => x.done);
  const overdue = tasks.filter((x) => !x.done && x.date && x.date < today);
  const mits = open.filter((x) => x.mit);
  const inbox = tasks.filter((x) => !x.done && !x.date);
  const progress = todays.length ? done.length / todays.length : 0;
  const wide = width >= 700;

  const planDay = async () => {
    if (!(await hasAI())) {
      toast(t('aiNotSet'));
      return router.push('/me');
    }
    setPlanning(true);
    try {
      const r = await askCoach('planner', [{ role: 'user', text: PROMPTS.planDay() }]);
      toast([r.reply, ...r.applied].filter(Boolean).join('\n').slice(0, 400));
    } catch (e: any) {
      toast(e?.message ?? t('error'));
    } finally {
      setPlanning(false);
    }
  };

  return (
    <Screen>
      {/* Header */}
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Txt v="caption">{formatDate(today, t.language.intl)}</Txt>
          <Txt v="h1" numberOfLines={1}>
            {t(greetingKey())}, {user?.name?.split(' ')[0]}
          </Txt>
        </View>
        <Row gap={8}>
          {streak > 0 ? <Chip small icon="🔥" label={String(streak)} /> : null}
          <IconBtn name={theme === 'pearl' ? 'contrast' : c.dark ? 'moon' : 'sunny'} size={18} onPress={() => setSettings({ theme: theme === 'dark' ? 'light' : theme === 'light' ? 'pearl' : 'dark' })} label={t('theme')} />
        </Row>
      </Row>

      <QuickAdd />

      {/* Progress + rituals */}
      <Glass style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Ring value={progress} size={70} stroke={8}>
          <Txt v="mono">{Math.round(progress * 100)}%</Txt>
        </Ring>
        <View style={{ flex: 1, gap: 8 }}>
          <Txt v="h3">{t('progressToday', { done: done.length, total: todays.length })}</Txt>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            <Btn small title={t('planMyDay')} icon="sparkles" onPress={planDay} loading={planning} />
            <Btn small kind="soft" title={t('focusNow')} icon="timer-outline" onPress={() => router.push('/focus')} />
            <Btn small kind="ghost" title={t('reviewToday')} icon="moon-outline" onPress={() => router.push('/review')} />
          </Row>
        </View>
      </Glass>

      <LifeGlance />

      {/* Overdue */}
      {overdue.length ? (
        <Glass style={{ gap: 4, borderColor: c.warn + '66' }}>
          <SectionHeader
            title={`${t('overdue')} · ${overdue.length}`}
            icon="⏰"
            right={
              <Pressable onPress={() => overdue.forEach((x) => editTask(x.id, { date: today }))}>
                <Txt v="caption" color={c.accent}>
                  {t('moveToToday')}
                </Txt>
              </Pressable>
            }
          />
          {overdue.slice(0, 5).map((x) => (
            <TaskRow key={x.id} task={x} showDate />
          ))}
        </Glass>
      ) : null}

      {/* Top 3 */}
      <Glass style={{ gap: 4 }}>
        <SectionHeader title={t('top3')} icon="⭐" />
        {mits.length ? mits.map((x) => <TaskRow key={x.id} task={x} />) : <Txt v="caption">{t('top3Hint')}</Txt>}
      </Glass>

      {/* Schedule */}
      <Glass style={{ gap: 2 }}>
        {open.length === 0 && done.length === 0 ? <Empty emoji="🌸" text={t('noTasks')} /> : null}
        {PARTS.map((p) => {
          const list = open.filter((x) => x.part === p.key && !x.mit);
          if (!list.length) return null;
          return (
            <View key={p.key} style={{ marginBottom: 6 }}>
              <SectionHeader
                title={t(p.key)}
                icon={p.emoji}
                right={<IconBtn name="add" size={14} onPress={() => openEditor({ draft: { date: today, part: p.key, time: p.key === 'morning' ? '09:00' : p.key === 'afternoon' ? '14:00' : p.key === 'evening' ? '19:00' : undefined } })} label={t('add')} />}
              />
              {list.map((x) => (
                <TaskRow key={x.id} task={x} />
              ))}
            </View>
          );
        })}
        {done.length ? (
          <Pressable onPress={() => setShowDone((s) => !s)} style={{ paddingVertical: 8 }}>
            <Txt v="caption">
              {showDone ? '⌄' : '›'} {t('doneCount', { n: done.length })}
            </Txt>
          </Pressable>
        ) : null}
        {showDone && done.map((x) => <TaskRow key={x.id} task={x} />)}
      </Glass>

      {inbox.length ? (
        <Glass style={{ gap: 2 }}>
          <SectionHeader title={`${t('inbox')} · ${inbox.length}`} icon="📥" />
          {inbox.slice(0, 6).map((x) => (
            <TaskRow key={x.id} task={x} />
          ))}
        </Glass>
      ) : null}

      {/* Wellness grid */}
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 14, flexWrap: 'wrap' }}>
        {[SleepCard, WaterCard, MoveCard, SugarCard, HabitOfWeekCard, SupplementsCard].map((Card, i) => (
          <View key={i} style={wide ? { flexBasis: width >= 1100 ? '31%' : '48%', flexGrow: 1 } : undefined}>
            <Card />
          </View>
        ))}
      </View>

      <MindCard />
      <Text style={{ textAlign: 'center', color: c.faint, fontSize: 12, marginTop: 4 }}>✦ {t('tagline')} ✦</Text>
    </Screen>
  );
}
