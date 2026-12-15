import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useT } from '../i18n';
import { addDaysKey, dayDiff, minToTime, sleepHours, timeToMin, todayKey, weekKeys } from '../lib/date';
import { haptic } from '../lib/tasks';
import { EMPTY_DAY, EMPTY_LIST, uid, useData } from '../store/data';
import { useTheme } from '../theme';
import { Check } from './tasks';
import { Badge, Btn, Chip, Field, Glass, Icon, IconBtn, Progress, Row, Sheet, Stepper, Txt } from './ui';
import { DotDigits, Heatmap, Ring, SleepGauge, Sparkline, SwipeToDone, WaterGlass, WeekDots } from './widgets';

const coach = (id: string) => () => router.push({ pathname: '/coach/[id]', params: { id } });

function Status({ ok, mid }: { ok: boolean; mid: boolean }) {
  const t = useT();
  const c = useTheme();
  const label = ok ? t('onTrack') : mid ? t('gettingThere') : t('needsLove');
  const color = ok ? c.good : mid ? c.accent : c.warn;
  return (
    <Row gap={4} style={{ alignSelf: 'flex-start', borderWidth: 1, borderColor: c.border, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
      <Icon name="trending-up" size={12} color={color} />
      <Txt v="caption" color={color}>
        {label}
      </Txt>
    </Row>
  );
}

function CardHead({ emoji, title, badge, badgeEmoji, onBadge }: { emoji: string; title: string; badge?: string; badgeEmoji?: string; onBadge?: () => void }) {
  return (
    <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }} gap={8}>
      <Row gap={8}>
        <Text style={{ fontSize: 18 }}>{emoji}</Text>
        <Txt v="h3">{title}</Txt>
      </Row>
      {badge ? <Badge label={badge} emoji={badgeEmoji} onPress={onBadge} /> : null}
    </Row>
  );
}

// ---------- Sleep ----------
export function SleepCard() {
  const t = useT();
  const c = useTheme();
  const today = todayKey();
  const day = useData((s) => s.data!.days[today] ?? EMPTY_DAY);
  const goal = useData((s) => s.data!.settings.sleepGoal);
  const updateDay = useData((s) => s.updateDay);
  const [edit, setEdit] = useState(false);
  const hours = sleepHours(day.sleepStart, day.sleepEnd);
  const ok = hours != null && hours >= goal[0] && hours <= goal[1] + 0.5;
  const shift = (field: 'sleepStart' | 'sleepEnd', delta: number) => {
    const cur = timeToMin(day[field]) ?? (field === 'sleepStart' ? 23 * 60 : 7 * 60);
    updateDay(today, { [field]: minToTime(cur + delta) });
  };
  return (
    <Glass style={{ gap: 10 }}>
      <CardHead emoji="🌙" title={t('sleep')} badge={t('aiSleepCoach')} badgeEmoji="😴" onBadge={coach('sleep')} />
      <Row gap={8}>
        <Status ok={ok} mid={hours != null && hours >= goal[0] - 1} />
        <Txt v="caption">{t('goalSleep', { a: goal[0], b: goal[1] })}</Txt>
      </Row>
      <SleepGauge hours={hours} goal={goal} labels={{ poor: t('poor'), fair: t('fair'), good: t('good'), great: t('great') }} />
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt v="caption">
          {day.sleepStart ?? '--:--'} → {day.sleepEnd ?? '--:--'}
          {hours != null ? ` · ${hours >= goal[0] ? t('good').toLowerCase() : t('fair').toLowerCase()}` : ''}
        </Txt>
        <Txt v="caption" color={c.accent} style={{ textDecorationLine: 'underline' }} onPress={() => setEdit(true)}>
          {t('exactTimes')}
        </Txt>
      </Row>
      <View style={{ height: 1, backgroundColor: c.border }} />
      <Row>
        <Check done={!!day.phoneAwayDone} onPress={() => updateDay(today, { phoneAwayDone: !day.phoneAwayDone })} />
        <Txt style={{ flex: 1 }}>{t('phoneAway')}</Txt>
      </Row>
      <Sheet visible={edit} onClose={() => setEdit(false)} title={`🌙 ${t('sleep')}`}>
        {(['sleepStart', 'sleepEnd'] as const).map((f) => (
          <Row key={f} style={{ justifyContent: 'space-between' }}>
            <Txt>{f === 'sleepStart' ? t('bedTime') : t('wakeTime')}</Txt>
            <Row gap={8}>
              <IconBtn name="remove" size={16} onPress={() => shift(f, -15)} />
              <Txt v="mono" style={{ width: 60, textAlign: 'center' }}>
                {day[f] ?? '--:--'}
              </Txt>
              <IconBtn name="add" size={16} onPress={() => shift(f, 15)} />
            </Row>
          </Row>
        ))}
        <Txt v="caption">{hours != null ? `${hours} h` : ''}</Txt>
        <Btn title={t('done')} onPress={() => setEdit(false)} />
      </Sheet>
    </Glass>
  );
}

// ---------- Food & water ----------
export function WaterCard() {
  const t = useT();
  const c = useTheme();
  const today = todayKey();
  const water = useData((s) => s.data!.days[today]?.water ?? 0);
  const s = useData((st) => st.data!.settings);
  const updateDay = useData((st) => st.updateDay);
  const [history, setHistory] = useState<number[]>([]);
  const glasses = Math.floor(water / s.glassMl);
  const goalGlasses = Math.round(s.waterGoalMl / s.glassMl);
  const add = (ml: number) => {
    haptic();
    setHistory((h) => [...h, ml]);
    updateDay(today, (d) => ({ water: (d.water ?? 0) + ml }));
  };
  const undo = () => {
    const last = history[history.length - 1] ?? s.glassMl;
    setHistory((h) => h.slice(0, -1));
    updateDay(today, (d) => ({ water: Math.max(0, (d.water ?? 0) - last) }));
  };
  return (
    <Glass style={{ gap: 10 }}>
      <CardHead emoji="💧" title={t('foodWater')} badge={t('aiFoodCoach')} badgeEmoji="🥗" onBadge={coach('food')} />
      <Status ok={water >= s.waterGoalMl} mid={water >= s.waterGoalMl / 2} />
      <Row gap={16} style={{ alignItems: 'flex-end' }}>
        <WaterGlass fill={water / s.waterGoalMl} size={120} />
        <View style={{ flex: 1, gap: 8 }}>
          <Row gap={6} style={{ alignItems: 'flex-end' }}>
            <DotDigits value={String(glasses)} dot={4} color={c.water} />
            <Txt v="caption" style={{ flexShrink: 1 }}>{t('glassesOf', { n: glasses, goal: goalGlasses })}</Txt>
          </Row>
          <Txt v="caption">{t('litersOf', { a: (water / 1000).toFixed(2), b: (s.waterGoalMl / 1000).toFixed(1) })}</Txt>
          <Row gap={3}>
            {Array.from({ length: goalGlasses }, (_, i) => (
              <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < glasses ? c.water : c.track }} />
            ))}
          </Row>
          <Row gap={6} style={{ flexWrap: 'wrap' }}>
            <Chip small label={t('addGlass')} onPress={() => add(s.glassMl)} />
            <Chip small label={`${t('addBottle')} ${s.bottleMl / 1000}L`} onPress={() => add(s.bottleMl)} />
            <Chip small icon="arrow-undo" label={t('undo')} onPress={undo} />
          </Row>
        </View>
      </Row>
    </Glass>
  );
}

// ---------- Move my body ----------
export function MoveCard() {
  const t = useT();
  const c = useTheme();
  const today = todayKey();
  const day = useData((s) => s.data!.days[today] ?? EMPTY_DAY);
  const days = useData((s) => s.data!.days);
  const set = useData((s) => s.data!.settings);
  const updateDay = useData((s) => s.updateDay);
  const week = weekKeys(new Date(), set.weekStartsMonday);
  const count = week.filter((k) => days[k]?.workout).length;
  return (
    <Glass style={{ gap: 10 }}>
      <CardHead emoji="🏋️" title={t('moveBody')} badge={t('aiFitnessCoach')} badgeEmoji="💪" onBadge={coach('fitness')} />
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        <Status ok={count >= set.workoutsPerWeek} mid={count > 0} />
        <Txt v="caption" style={{ flexShrink: 1 }}>{t('workoutGoal', { n: set.workoutsPerWeek, steps: set.stepsGoal.toLocaleString() })}</Txt>
      </Row>
      <SwipeToDone label={t('workedOut')} done={!!day.workout} onDone={(v) => { haptic('success'); updateDay(today, { workout: v }); }} />
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt v="caption">
          {count}/{set.workoutsPerWeek} · {t('thisWeek')}
        </Txt>
        <Row gap={4}>
          {week.map((k) => (
            <View key={k} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: days[k]?.workout ? c.accent2 : c.track }} />
          ))}
        </Row>
      </Row>
      <Stepper label={`👟 ${t('steps')}`} value={day.steps ?? 0} step={500} onChange={(v) => updateDay(today, { steps: v })} />
      <Progress value={(day.steps ?? 0) / set.stepsGoal} color={c.good} />
      <Row gap={16}>
        <Txt v="caption" color={c.accent} style={{ textDecorationLine: 'underline' }} onPress={() => router.push({ pathname: '/coach/[id]', params: { id: 'fitness', q: 'quick' } })}>
          ⚡ {t('quickWorkout')}
        </Txt>
      </Row>
    </Glass>
  );
}

// ---------- Sugar-free streak ----------
const MEDALS = [3, 7, 14, 30, 60, 100, 180, 365];
export function SugarCard() {
  const t = useT();
  const since = useData((s) => s.data!.settings.sugarFreeSince);
  const setSettings = useData((s) => s.setSettings);
  const days = since ? Math.max(0, dayDiff(since, todayKey())) : 0;
  const next = MEDALS.find((m) => m > days) ?? days + 100;
  const prev = [...MEDALS].reverse().find((m) => m <= days) ?? 0;
  return (
    <Glass style={{ gap: 10 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt v="label">🍬 {t('sugarFree')}</Txt>
      </Row>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View style={{ gap: 8 }}>
          <DotDigits value={String(days)} dot={6} />
          <Txt v="h3">{t('daysSugarFree')}</Txt>
          <Txt v="caption">{t('nextMedal', { n: next })}</Txt>
        </View>
        <Ring value={(days - prev) / Math.max(1, next - prev)} size={84} stroke={8}>
          <Text style={{ fontSize: 30 }}>{days >= 30 ? '🏆' : days >= 7 ? '🥇' : '🧁'}</Text>
        </Ring>
      </Row>
      {since ? (
        <Btn small kind="ghost" title={t('hadSugar')} icon="refresh" onPress={() => setSettings({ sugarFreeSince: addDaysKey(todayKey(), 0) })} />
      ) : (
        <Btn small kind="soft" title={t('startStreak')} icon="flame" onPress={() => setSettings({ sugarFreeSince: todayKey() })} />
      )}
    </Glass>
  );
}

// ---------- Habit of the week ----------
export function HabitOfWeekCard() {
  const t = useT();
  const c = useTheme();
  const habits = useData((s) => s.data!.habits);
  const hid = useData((s) => s.data!.settings.habitOfWeekId);
  const monday = useData((s) => s.data!.settings.weekStartsMonday);
  const setSettings = useData((s) => s.setSettings);
  const toggle = useData((s) => s.toggleHabit);
  const [pick, setPick] = useState(false);
  const habit = habits.find((h) => h.id === hid) ?? habits[0];
  const week = weekKeys(new Date(), monday);
  const intl = t.language.intl;
  const labels = week.map((k) => new Date(k + 'T12:00:00').toLocaleDateString(intl, { weekday: 'narrow' }));
  if (!habit) {
    return (
      <Glass style={{ gap: 10 }}>
        <Txt v="label">🌱 {t('habitOfWeek')}</Txt>
        <Btn small kind="soft" icon="add" title={t('newHabit')} onPress={() => router.push('/goals')} />
      </Glass>
    );
  }
  const n = week.filter((k) => habit.log.includes(k)).length;
  return (
    <Glass style={{ gap: 10 }}>
      <Txt v="label">🌱 {t('habitOfWeek')}</Txt>
      <Pressable onPress={() => setPick(true)}>
        <Row gap={6}>
          <Txt v="h2">
            {habit.emoji} {habit.title}
          </Txt>
          <Icon name="chevron-down" size={16} color={c.sub} />
        </Row>
      </Pressable>
      <Row gap={8} style={{ alignItems: 'flex-end' }}>
        <DotDigits value={String(n)} dot={5} color={c.water} />
        <Txt v="caption">{t('daysThisWeek', { n: habit.targetPerWeek })}</Txt>
      </Row>
      <WeekDots days={week} log={habit.log} labels={labels} onToggle={(d) => { haptic(); toggle(habit.id, d); }} />
      <Sheet visible={pick} onClose={() => setPick(false)} title={t('habitOfWeek')}>
        {habits.map((h) => (
          <Chip key={h.id} label={`${h.emoji} ${h.title}`} active={h.id === habit.id} onPress={() => { setSettings({ habitOfWeekId: h.id }); setPick(false); }} />
        ))}
      </Sheet>
    </Glass>
  );
}

// ---------- Supplements ----------
const PILL_COLORS = ['#f6c177', '#c9b6ff', '#9fd8ff', '#f6a8cf', '#8fe3b0', '#ffd27a'];
export function SupplementsCard() {
  const t = useT();
  const c = useTheme();
  const today = todayKey();
  const list = useData((s) => s.data!.supplements);
  const taken = useData((s) => s.data!.days[today]?.supplements ?? (EMPTY_LIST as readonly string[]));
  const updateDay = useData((s) => s.updateDay);
  const setSupplements = useData((s) => s.setSupplements);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const toggle = (id: string) => {
    haptic();
    updateDay(today, { supplements: taken.includes(id) ? taken.filter((x) => x !== id) : [...taken, id] });
  };
  return (
    <Glass style={{ gap: 10 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row gap={8}>
          <Text style={{ fontSize: 18 }}>💊</Text>
          <Txt v="h3">{t('supplements')}</Txt>
        </Row>
        <IconBtn name="add" size={16} onPress={() => setAdding(true)} label={t('addSupplement')} />
      </Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 10 }}>
        {list.map((p) => {
          const on = taken.includes(p.id);
          return (
            <Pressable
              key={p.id}
              onPress={() => toggle(p.id)}
              onLongPress={() => setSupplements(list.filter((x) => x.id !== p.id))}
              style={{ width: 96, height: 104, borderRadius: 20, backgroundColor: c.cardStrong, borderWidth: 1, borderColor: on ? p.color : c.border, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <View style={{ flexDirection: 'row', transform: [{ rotate: '-25deg' }] }}>
                <View style={{ width: 22, height: 40, borderTopLeftRadius: 12, borderBottomLeftRadius: 12, backgroundColor: p.color }} />
                <View style={{ width: 22, height: 40, borderTopRightRadius: 12, borderBottomRightRadius: 12, backgroundColor: p.color, opacity: 0.55 }} />
              </View>
              <Text style={{ color: c.text, fontSize: 11, fontWeight: '600' }} numberOfLines={1}>
                {p.name}
              </Text>
              {on ? (
                <View style={{ position: 'absolute', top: 6, right: 6, width: 20, height: 20, borderRadius: 10, backgroundColor: c.accent2, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="checkmark" size={13} color="#1b0f2a" />
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
      <Txt v="caption">
        {taken.length}/{list.length} {t('done').toLowerCase()}
      </Txt>
      <Sheet visible={adding} onClose={() => setAdding(false)} title={t('addSupplement')}>
        <Field label={t('name')} value={name} onChangeText={setName} />
        <Field label="Dose" value={dose} onChangeText={setDose} />
        <Btn
          title={t('add')}
          onPress={() => {
            if (!name.trim()) return;
            setSupplements([...list, { id: uid(), name: name.trim(), dose, color: PILL_COLORS[list.length % PILL_COLORS.length] }]);
            setName('');
            setDose('');
            setAdding(false);
          }}
        />
      </Sheet>
    </Glass>
  );
}

// ---------- My mind today (mood & energy) ----------
const MOODS = ['😞', '😕', '😐', '🙂', '😄'];
export function MindCard() {
  const t = useT();
  const c = useTheme();
  const today = todayKey();
  const days = useData((s) => s.data!.days);
  const updateDay = useData((s) => s.updateDay);
  const day = days[today] ?? {};
  // last 12 weeks, column per week
  const keys = Array.from({ length: 84 }, (_, i) => addDaysKey(today, i - 83));
  const moods = keys.map((k) => days[k]?.mood ?? null);
  const energy14 = Array.from({ length: 14 }, (_, i) => days[addDaysKey(today, i - 13)]?.energy ?? null);
  return (
    <Glass style={{ gap: 12 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt v="h2" style={{ fontStyle: 'italic' }}>
          {t('myMindToday')}
        </Txt>
        <Badge label={t('coachMind')} emoji="🫧" onPress={coach('mind')} />
      </Row>
      <Txt v="label">{t('mood')}</Txt>
      <Row gap={6} style={{ justifyContent: 'space-between' }}>
        {MOODS.map((m, i) => (
          <Pressable
            key={m}
            onPress={() => { haptic(); updateDay(today, { mood: i + 1 }); }}
            accessibilityRole="button" accessibilityState={{ selected: day.mood === i + 1 }} style={{ flex: 1, maxWidth: 56, aspectRatio: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: day.mood === i + 1 ? c.accent + '55' : c.track, borderWidth: day.mood === i + 1 ? 1.5 : 0, borderColor: c.accent }}>
            <Text style={{ fontSize: 24 }} maxFontSizeMultiplier={1.1}>{m}</Text>
          </Pressable>
        ))}
      </Row>
      <Txt v="label">{t('energy')}</Txt>
      <Row gap={6}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} onPress={() => { haptic(); updateDay(today, { energy: n }); }} style={{ flex: 1, height: 26, borderRadius: 8, backgroundColor: (day.energy ?? 0) >= n ? c.heat[Math.min(5, n)] : c.track }} accessibilityLabel={`${t('energy')} ${n}`} />
        ))}
      </Row>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap' }} gap={12}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <Heatmap values={moods} columns={12} cell={13} gap={3} />
        </ScrollView>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Txt v="caption">{t('energy')} · 14d</Txt>
          <Sparkline values={energy14} width={130} height={44} color={c.accent2} />
        </View>
      </Row>
    </Glass>
  );
}
