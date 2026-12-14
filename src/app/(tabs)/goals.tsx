import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Check, MicButton } from '../../components/tasks';
import { Btn, Chip, Empty, Field, Glass, IconBtn, Progress, Row, SectionHeader, Screen, Sheet, Stepper, Txt } from '../../components/ui';
import { Ring, WeekDots } from '../../components/widgets';
import { useT, type TKey } from '../../i18n';
import { askCoach, hasAI, PROMPTS } from '../../lib/assistant';
import { addDaysKey, todayKey, weekKeys } from '../../lib/date';
import { syncSystemNotifications } from '../../lib/notifications';
import { haptic } from '../../lib/tasks';
import type { Goal, GoalArea, Habit } from '../../lib/types';
import { uid, useData } from '../../store/data';
import { toast } from '../../store/ui';
import { AREA_EMOJI, useTheme } from '../../theme';

const AREAS: GoalArea[] = ['health', 'career', 'money', 'learning', 'relationships', 'mind', 'fun', 'other'];
const areaKey = (a: GoalArea) => `area${a[0].toUpperCase()}${a.slice(1)}` as TKey;

export function goalProgress(g: Goal) {
  if (g.metric && g.metric.target > 0) return Math.min(1, g.metric.current / g.metric.target);
  if (!g.milestones.length) return 0;
  return g.milestones.filter((m) => m.done).length / g.milestones.length;
}

function habitStreak(h: Habit) {
  let k = todayKey();
  if (!h.log.includes(k)) k = addDaysKey(k, -1);
  let n = 0;
  while (h.log.includes(k)) {
    n++;
    k = addDaysKey(k, -1);
  }
  return n;
}

const resyncHabits = () => {
  const d = useData.getState().data!;
  syncSystemNotifications(d.settings, d.habits, d.systemNotifIds).then((ids) => useData.getState().setSystemNotifIds(ids));
};

export default function Goals() {
  const t = useT();
  const allGoals = useData((s) => s.data!.goals);
  const goals = allGoals.filter((g) => !g.archived);
  const habits = useData((s) => s.data!.habits);
  const monday = useData((s) => s.data!.settings.weekStartsMonday);
  const toggleHabit = useData((s) => s.toggleHabit);
  const [goalEdit, setGoalEdit] = useState<string | 'new' | null>(null);
  const [habitEdit, setHabitEdit] = useState<string | 'new' | null>(null);
  const [architect, setArchitect] = useState(false);
  const week = weekKeys(new Date(), monday);
  const labels = week.map((k) => new Date(k + 'T12:00:00').toLocaleDateString(t.language.intl, { weekday: 'narrow' }));

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Txt v="h1">{t('goals')}</Txt>
          <Txt v="sub">{t('goalsSub')}</Txt>
        </View>
        <Btn small title={t('newGoal')} icon="add" onPress={() => setGoalEdit('new')} />
      </Row>

      <Pressable onPress={() => setArchitect(true)}>
        <LinearGradient colors={['#8f6bff', '#f49ac4']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 24, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Text style={{ fontSize: 34 }}>🪄</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 17 }}>{t('goalArchitect')}</Text>
            <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 13 }}>{t('goalArchitectDesc')}</Text>
          </View>
        </LinearGradient>
      </Pressable>

      {goals.length === 0 ? <Empty emoji="🎯" text={t('noGoals')} /> : null}
      {goals.map((g) => (
        <GoalCard key={g.id} goal={g} onEdit={() => setGoalEdit(g.id)} />
      ))}

      <SectionHeader title={t('habits')} icon="🌱" right={<IconBtn name="add" size={16} onPress={() => setHabitEdit('new')} label={t('newHabit')} />} />
      {habits.map((h) => {
        const n = week.filter((k) => h.log.includes(k)).length;
        return (
          <Glass key={h.id} style={{ gap: 10 }} onPress={() => setHabitEdit(h.id)}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Row style={{ flex: 1 }}>
                <Text style={{ fontSize: 22 }}>{h.emoji}</Text>
                <View style={{ flex: 1 }}>
                  <Txt v="h3">{h.title}</Txt>
                  <Txt v="caption">
                    {n}/{h.targetPerWeek} · 🔥 {habitStreak(h)}
                    {h.reminderTime ? ` · ⏰ ${h.reminderTime}` : ''}
                  </Txt>
                </View>
              </Row>
              <Check done={h.log.includes(todayKey())} onPress={() => { haptic('success'); toggleHabit(h.id); }} />
            </Row>
            {h.cue ? <Txt v="caption">🧭 {h.cue}</Txt> : null}
            <WeekDots days={week} log={h.log} labels={labels} onToggle={(d) => toggleHabit(h.id, d)} />
          </Glass>
        );
      })}

      {goalEdit ? <GoalSheet id={goalEdit === 'new' ? undefined : goalEdit} onClose={() => setGoalEdit(null)} /> : null}
      {habitEdit ? <HabitSheet id={habitEdit === 'new' ? undefined : habitEdit} onClose={() => setHabitEdit(null)} /> : null}
      <ArchitectSheet visible={architect} onClose={() => setArchitect(false)} />
    </Screen>
  );
}

function GoalCard({ goal, onEdit }: { goal: Goal; onEdit: () => void }) {
  const t = useT();
  const c = useTheme();
  const upsert = useData((s) => s.upsertGoal);
  const allTasks = useData((s) => s.data!.tasks);
  const linked = allTasks.filter((x) => x.goalId === goal.id);
  const [open, setOpen] = useState(false);
  const p = goalProgress(goal);
  const daysLeft = goal.targetDate ? Math.ceil((new Date(goal.targetDate).getTime() - Date.now()) / 86400000) : null;
  return (
    <Glass style={{ gap: 10 }} onPress={() => setOpen(!open)}>
      <Row>
        <Ring value={p} size={58} stroke={6}>
          <Text style={{ fontSize: 20 }}>{AREA_EMOJI[goal.area]}</Text>
        </Ring>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="h3">{goal.title}</Txt>
          {goal.why ? (
            <Txt v="caption" numberOfLines={open ? undefined : 1}>
              {goal.why}
            </Txt>
          ) : null}
          <Txt v="caption" color={c.accent}>
            {Math.round(p * 100)}%{daysLeft != null ? ` · ${daysLeft}d` : ''}
            {linked.length ? ` · ${linked.filter((x) => x.done).length}/${linked.length} ✓` : ''}
          </Txt>
        </View>
        <IconBtn name="create-outline" size={16} onPress={onEdit} label={t('edit')} />
      </Row>
      {goal.metric ? (
        <Stepper
          label={`${goal.metric.unit}`}
          value={goal.metric.current}
          suffix={` / ${goal.metric.target}`}
          step={1}
          onChange={(v) => upsert({ ...goal, metric: { ...goal.metric!, current: v } })}
        />
      ) : null}
      {open || goal.milestones.length <= 4
        ? goal.milestones.map((m) => (
            <Row key={m.id}>
              <Check
                done={m.done}
                onPress={() => {
                  haptic('success');
                  upsert({ ...goal, milestones: goal.milestones.map((x) => (x.id === m.id ? { ...x, done: !x.done } : x)) });
                }}
              />
              <Txt style={{ flex: 1, textDecorationLine: m.done ? 'line-through' : 'none', color: m.done ? c.faint : c.text }}>{m.title}</Txt>
            </Row>
          ))
        : <Progress value={p} />}
    </Glass>
  );
}

function GoalSheet({ id, onClose }: { id?: string; onClose: () => void }) {
  const t = useT();
  const c = useTheme();
  const existing = useData((s) => (id ? s.data!.goals.find((g) => g.id === id) : undefined));
  const upsert = useData((s) => s.upsertGoal);
  const del = useData((s) => s.deleteGoal);
  const [g, setG] = useState<Partial<Goal>>(existing ?? { title: '', area: 'health', milestones: [] });
  const [ms, setMs] = useState('');
  const [metricOn, setMetricOn] = useState(!!existing?.metric);
  const save = () => {
    if (!g.title?.trim()) return onClose();
    const milestones = ms.trim() ? [...(g.milestones ?? []), { id: uid(), title: ms.trim(), done: false }] : g.milestones ?? [];
    upsert({ ...(g as Goal), title: g.title.trim(), milestones, metric: metricOn ? g.metric ?? { unit: '', target: 10, current: 0 } : undefined });
    onClose();
  };
  return (
    <Sheet visible onClose={save} title={existing ? t('edit') : t('newGoal')} right={existing ? <IconBtn name="trash-outline" size={16} color={c.danger} style={{ marginRight: 8 }} onPress={() => { del(existing.id); onClose(); }} /> : null}>
      <Field label={t('goalTitle')} value={g.title} onChangeText={(v) => setG({ ...g, title: v })} autoFocus={!existing} />
      <Field label={t('why')} value={g.why} onChangeText={(v) => setG({ ...g, why: v })} multiline />
      <Txt v="label">{t('area')}</Txt>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {AREAS.map((a) => (
          <Chip key={a} small icon={AREA_EMOJI[a]} label={t(areaKey(a))} active={g.area === a} onPress={() => setG({ ...g, area: a })} />
        ))}
      </Row>
      <Field label={t('targetDate')} value={g.targetDate ?? ''} onChangeText={(v) => setG({ ...g, targetDate: v || undefined })} placeholder="YYYY-MM-DD" />
      <Chip icon="stats-chart" label={t('measurable')} active={metricOn} onPress={() => setMetricOn(!metricOn)} />
      {metricOn ? (
        <Row>
          <View style={{ flex: 2 }}>
            <Field label={t('unit')} value={g.metric?.unit ?? ''} onChangeText={(v) => setG({ ...g, metric: { target: 10, current: 0, ...g.metric, unit: v } })} />
          </View>
          <View style={{ flex: 1 }}>
            <Field label={t('target')} keyboardType="numeric" value={String(g.metric?.target ?? '')} onChangeText={(v) => setG({ ...g, metric: { unit: '', current: 0, ...g.metric, target: Number(v) || 0 } })} />
          </View>
        </Row>
      ) : null}
      <Txt v="label">{t('milestones')}</Txt>
      {(g.milestones ?? []).map((m) => (
        <Row key={m.id}>
          <Txt style={{ flex: 1 }}>• {m.title}</Txt>
          <IconBtn name="close" size={14} onPress={() => setG({ ...g, milestones: g.milestones!.filter((x) => x.id !== m.id) })} />
        </Row>
      ))}
      <Field
        value={ms}
        onChangeText={setMs}
        placeholder={t('addMilestone')}
        submitBehavior="submit"
        onSubmitEditing={() => {
          if (!ms.trim()) return;
          setG({ ...g, milestones: [...(g.milestones ?? []), { id: uid(), title: ms.trim(), done: false }] });
          setMs('');
        }}
      />
      <Btn title={t('save')} icon="checkmark" onPress={save} />
    </Sheet>
  );
}

const EMOJIS = ['✨', '💧', '📚', '🧘', '🏃', '🥗', '😴', '✍️', '🎸', '🧠', '🙏', '💪', '🚭', '📵', '🌿', '💰'];

function HabitSheet({ id, onClose }: { id?: string; onClose: () => void }) {
  const t = useT();
  const c = useTheme();
  const existing = useData((s) => (id ? s.data!.habits.find((h) => h.id === id) : undefined));
  const upsert = useData((s) => s.upsertHabit);
  const del = useData((s) => s.deleteHabit);
  const [h, setH] = useState<Partial<Habit>>(existing ?? { title: '', emoji: '✨', targetPerWeek: 7 });
  const save = () => {
    if (h.title?.trim()) {
      upsert({ ...(h as Habit), title: h.title.trim() });
      resyncHabits();
    }
    onClose();
  };
  return (
    <Sheet visible onClose={save} title={existing ? t('edit') : t('newHabit')} right={existing ? <IconBtn name="trash-outline" size={16} color={c.danger} style={{ marginRight: 8 }} onPress={() => { del(existing.id); resyncHabits(); onClose(); }} /> : null}>
      <Field label={t('habitTitle')} value={h.title} onChangeText={(v) => setH({ ...h, title: v })} autoFocus={!existing} />
      <Row gap={6} style={{ flexWrap: 'wrap' }}>
        {EMOJIS.map((e) => (
          <Pressable key={e} onPress={() => setH({ ...h, emoji: e })} style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: h.emoji === e ? c.accent + '55' : c.card }}>
            <Text style={{ fontSize: 20 }}>{e}</Text>
          </Pressable>
        ))}
      </Row>
      <Stepper label={t('timesPerWeek')} value={h.targetPerWeek ?? 7} min={1} max={7} onChange={(v) => setH({ ...h, targetPerWeek: v })} />
      <Field label={`🧭 ${t('cue')}`} value={h.cue ?? ''} onChangeText={(v) => setH({ ...h, cue: v })} placeholder={t('ifThenHint')} />
      <Field label={`⏰ ${t('remindAt')}`} value={h.reminderTime ?? ''} onChangeText={(v) => setH({ ...h, reminderTime: /^\d{2}:\d{2}$/.test(v) ? v : v || undefined })} placeholder="HH:MM" />
      <Btn title={t('save')} icon="checkmark" onPress={save} />
    </Sheet>
  );
}

export function ArchitectSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useT();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState('');
  const run = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      if (await hasAI()) {
        const r = await askCoach('planner', [{ role: 'user', text: PROMPTS.goalArchitect(text) }]);
        setReply([r.reply, '', ...r.applied].join('\n'));
        resyncHabits();
      } else {
        const lines = text.split(/\n|,|;/).map((s) => s.trim()).filter(Boolean);
        lines.forEach((l) => useData.getState().upsertGoal({ title: l, area: 'other', milestones: [] }));
        toast(`${t('offlineParsed')} · ${lines.length}`);
        onClose();
      }
      setText('');
    } catch (e: any) {
      toast(e?.message ?? t('error'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={() => { setReply(''); onClose(); }} title={`🪄 ${t('goalArchitect')}`}>
      {reply ? (
        <>
          <Txt>{reply}</Txt>
          <Btn title={t('done')} onPress={() => { setReply(''); onClose(); }} />
        </>
      ) : (
        <>
          <Txt v="sub">{t('onbSub')}</Txt>
          <Field value={text} onChangeText={setText} multiline placeholder={t('onbPlaceholder')} style={{ minHeight: 160, textAlignVertical: 'top' }} />
          <Row>
            <MicButton onText={(s) => setText((p) => (p ? `${p}\n${s}` : s))} />
            <Btn title={t('buildMyPlanner')} icon="sparkles" loading={busy} onPress={run} style={{ flex: 1 }} />
          </Row>
        </>
      )}
    </Sheet>
  );
}
