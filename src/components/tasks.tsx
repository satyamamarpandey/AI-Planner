import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT, type TKey } from '../i18n';
import { askCoach, breakDownTask, hasAI, PROMPTS } from '../lib/assistant';
import { addDaysKey, todayKey } from '../lib/date';
import { executeRouted } from '../lib/jarvis';
import { parseQuickAdd, splitBrainDump } from '../lib/nlp';
import { routeInput } from '../lib/router';
import { createTask, editTask, haptic, removeTask, toggleTask } from '../lib/tasks';
import type { CalendarKind, Repeat, Task } from '../lib/types';
import { useVoice } from '../lib/voice';
import { EMPTY_LIST, uid, useData } from '../store/data';
import { toast, useUI } from '../store/ui';
import { CAL_COLORS, radius, useTheme } from '../theme';
import { Btn, Chip, Field, Icon, IconBtn, Row, Sheet, Toggle, Txt } from './ui';

// ---------- Checkbox ----------
export function Check({ done, onPress, color }: { done: boolean; onPress: () => void; color?: string }) {
  const c = useTheme();
  const scale = useState(() => new Animated.Value(1))[0];
  return (
    <Pressable
      hitSlop={10}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      onPress={() => {
        Animated.sequence([
          Animated.timing(scale, { toValue: 0.8, duration: 80, useNativeDriver: true }),
          Animated.spring(scale, { toValue: 1, useNativeDriver: true, friction: 4 }),
        ]).start();
        onPress();
      }}>
      <Animated.View
        style={{
          width: 24,
          height: 24,
          borderRadius: 12,
          borderWidth: 2,
          borderColor: done ? c.checkFill ?? color ?? c.accent : c.faint,
          backgroundColor: done ? c.checkFill ?? color ?? c.accent : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ scale }],
        }}>
        {done ? <Icon name="checkmark" size={15} color={c.checkFill ? '#fff' : c.onSolid} /> : null}
      </Animated.View>
    </Pressable>
  );
}

// ---------- Task row ----------
export function TaskRow({ task, showDate }: { task: Task; showDate?: boolean }) {
  const c = useTheme();
  const t = useT();
  const openEditor = useUI((s) => s.openEditor);
  const subDone = task.subtasks.filter((s) => s.done).length;
  return (
    <Pressable
      onPress={() => openEditor({ id: task.id })}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, opacity: pressed ? 0.7 : 1 })}>
      <Check done={task.done} onPress={() => toggleTask(task.id)} color={CAL_COLORS[task.calendar]} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text
          style={{ color: task.done ? c.faint : c.text, fontSize: 15, fontWeight: '500', textDecorationLine: task.done ? 'line-through' : 'none' }}
          numberOfLines={2}>
          {task.mit ? '★ ' : ''}
          {task.title}
        </Text>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {task.time ? (
            <Txt v="caption" color={c.accent}>
              {task.time}
              {task.durationMin ? ` · ${task.durationMin}m` : ''}
            </Txt>
          ) : null}
          {showDate && task.date ? <Txt v="caption">{task.date}</Txt> : null}
          {(task.remindBefore ?? -1) >= 0 && task.time ? <Icon name="notifications-outline" size={12} color={c.sub} /> : null}
          {task.repeat !== 'none' ? <Icon name="repeat" size={12} color={c.sub} /> : null}
          {task.subtasks.length ? (
            <Txt v="caption">
              {subDone}/{task.subtasks.length}
            </Txt>
          ) : null}
          {task.important ? <Txt v="caption" color={c.warn}>!</Txt> : null}
          {task.urgent ? <Icon name="flash" size={11} color={c.danger} /> : null}
          {task.postponed && task.postponed >= 3 && !task.done ? <Txt v="caption" color={c.danger}>↻{task.postponed}</Txt> : null}
          {task.tags.map((g) => (
            <Txt key={g} v="caption">
              #{g}
            </Txt>
          ))}
        </Row>
      </View>
      {!task.done ? (
        <Pressable
          hitSlop={8}
          onPress={() => router.push({ pathname: '/focus', params: { taskId: task.id } })}
          accessibilityLabel={t('focusNow')}
          style={{ padding: 4 }}>
          <Icon name="play-circle-outline" size={22} color={c.sub} />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

// ---------- Voice button ----------
export function MicButton({ onText, size = 20, style }: { onText: (text: string) => void; size?: number; style?: any }) {
  const c = useTheme();
  const t = useT();
  const v = useVoice(t.language.speech, onText);
  const pulse = useState(() => new Animated.Value(1))[0];
  useEffect(() => {
    if (!v.listening) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.18, duration: 550, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 550, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v.listening, pulse]);
  useEffect(() => {
    if (v.error) toast(v.error === 'unavailable' || v.error === 'permission' ? t('voiceUnavailable') : v.error);
  }, [v.error]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={style}>
      <Animated.View style={{ transform: [{ scale: pulse }] }}>
        <IconBtn name={v.listening ? 'stop' : 'mic'} size={size} active={v.listening} onPress={() => { haptic(); v.toggle(); }} label={v.listening ? t('listening') : t('tapToSpeak')} />
      </Animated.View>
      {v.listening && v.partial ? (
        <View style={{ position: 'absolute', bottom: size + 26, right: 0, maxWidth: 260, backgroundColor: c.cardStrong, borderRadius: 14, padding: 8, borderWidth: 1, borderColor: c.border }}>
          <Txt v="caption" numberOfLines={3}>
            {v.partial}
          </Txt>
        </View>
      ) : null}
    </View>
  );
}

// ---------- Quick add bar ----------
/**
 * Natural-language quick add. Short input is parsed offline instantly;
 * long/complex input (or voice) goes to the AI planner when a key is set, so
 * "remind me to call mom tomorrow at 6 and book the dentist next week" becomes two tasks.
 */
export function QuickAdd({ defaultDate }: { defaultDate?: string | null }) {
  const c = useTheme();
  const t = useT();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [dump, setDump] = useState(false);

  const submit = async (value: string, fromVoice = false) => {
    const v = value.trim();
    if (!v) return;
    const complex = fromVoice || v.split(/\s+/).length > 9 || /\b(and|aur|y|et|und|e)\b.*\b(and|aur|y|et|und|e)\b|,.*,/i.test(v);
    if (complex && (await hasAI())) {
      setBusy(true);
      try {
        const r = await askCoach('planner', [{ role: 'user', text: v }], 'The user is using quick add: just create what they asked; reply in one short sentence.');
        if (r.applied.length) toast(r.applied.join('\n'));
        else toast(r.reply || t('error'));
        setText('');
      } catch {
        quick(v);
      } finally {
        setBusy(false);
      }
      return;
    }
    quick(v);
  };

  const quick = (v: string) => {
    // Smart routing: "spent 450 on dinner" → Money, "milk and eggs to groceries" → Groceries, …
    const r = routeInput(v);
    if (r.kind !== 'task' && r.kind !== 'stop') {
      const res = executeRouted(r);
      toast(res.applied.length ? res.applied.join('\n') : res.reply);
      if (res.route) router.navigate(res.route as any);
      if (res.focus) router.push({ pathname: '/focus', params: { taskId: res.focus.taskId ?? '', minutes: String(res.focus.minutes ?? '') } });
      setText('');
      return;
    }
    const parsed = parseQuickAdd(v);
    if (defaultDate !== undefined && !/\d/.test(v) && parsed.date === todayKey()) parsed.date = defaultDate;
    const task = createTask(parsed);
    toast(t('addedTask', { t: task.title }) + (task.time ? ` · ${task.time}` : '') + (task.date && task.date !== todayKey() ? ` · ${task.date}` : ''));
    setText('');
  };

  return (
    <>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: c.inputBg,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: c.border,
          paddingLeft: 16,
          paddingRight: 6,
          paddingVertical: 5,
        }}>
        <Icon name="add" size={20} color={c.sub} />
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={t('quickAddPlaceholder')}
          placeholderTextColor={c.faint}
          style={{ flex: 1, minWidth: 0, color: c.text, fontSize: 15, minHeight: 40 }}
          maxFontSizeMultiplier={1.5}
          onSubmitEditing={() => submit(text)}
          returnKeyType="done"
          submitBehavior="submit"
        />
        {busy ? <ActivityIndicator color={c.accent} /> : null}
        {text ? <IconBtn name="arrow-up" size={18} active onPress={() => submit(text)} label={t('add')} /> : <IconBtn name="list" size={18} onPress={() => setDump(true)} label={t('brainDump')} />}
        <MicButton onText={(s) => submit(s, true)} size={18} />
      </View>
      <BrainDumpSheet visible={dump} onClose={() => setDump(false)} />
    </>
  );
}

export function BrainDumpSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useT();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      if (await hasAI()) {
        const r = await askCoach('planner', [{ role: 'user', text: PROMPTS.brainDump(text) }]);
        toast(r.applied.length ? r.applied.join('\n') : r.reply);
      } else {
        const items = splitBrainDump(text);
        const log: string[] = [];
        items.forEach((i) => {
          // Each line goes where it belongs: groceries, money, notes, rules… or a task.
          const r = routeInput(i);
          if (r.kind === 'task') {
            const p = parseQuickAdd(i);
            createTask({ ...p, date: /\d|tomorrow|kal|today|aaj/i.test(i) ? p.date : null });
          } else if (r.kind !== 'query' && r.kind !== 'navigate' && r.kind !== 'stop' && r.kind !== 'focus') {
            log.push(...executeRouted(r).applied);
          }
        });
        toast([`${t('offlineParsed')} · ${items.length}`, ...log].join('\n'));
      }
      setText('');
      onClose();
    } catch (e: any) {
      toast(e?.message ?? t('error'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={`🧠 ${t('brainDump')}`}>
      <Txt v="sub">{t('brainDumpHint')}</Txt>
      <Field value={text} onChangeText={setText} multiline style={{ minHeight: 180, textAlignVertical: 'top' }} placeholder={t('onbPlaceholder')} />
      <Row>
        <MicButton onText={(s) => setText((p) => (p ? `${p}\n${s}` : s))} />
        <Btn title={t('add')} icon="sparkles" onPress={run} loading={busy} style={{ flex: 1 }} />
      </Row>
    </Sheet>
  );
}

// ---------- Task editor ----------
const REMINDERS = [-1, 0, 5, 10, 15, 30, 60, 120, 1440];
const DURATIONS = [15, 25, 30, 45, 60, 90, 120];
const REPEATS: Repeat[] = ['none', 'daily', 'weekdays', 'weekly', 'monthly'];
const CALS: CalendarKind[] = ['personal', 'work', 'family', 'health', 'study'];

export function TaskEditor() {
  const c = useTheme();
  const t = useT();
  const editor = useUI((s) => s.editor);
  const close = useUI((s) => s.closeEditor);
  const existing = useData((s) => (editor?.id ? s.data?.tasks.find((x) => x.id === editor.id) : undefined));
  const goals = useData((s) => s.data?.goals ?? EMPTY_LIST);
  const defRemind = useData((s) => s.data?.settings.defaultRemindBefore ?? 10);
  const [f, setF] = useState<Partial<Task>>({});
  const [subText, setSubText] = useState('');
  const [busy, setBusy] = useState(false);

  // Load the form whenever a different task/draft is opened (during render, not in an effect).
  const [loaded, setLoaded] = useState<typeof editor>(null);
  if (editor && editor !== loaded) {
    setLoaded(editor);
    setF(existing ? { ...existing } : { title: '', date: todayKey(), repeat: 'none', calendar: 'personal', subtasks: [], tags: [], important: false, urgent: false, remindBefore: -1, ...editor.draft });
    setSubText('');
  }

  if (!editor) return null;
  const set = (p: Partial<Task>) => setF((x) => ({ ...x, ...p }));

  const save = () => {
    if (!f.title?.trim()) return close();
    const payload = { ...f, title: f.title.trim() };
    if (subText.trim()) payload.subtasks = [...(payload.subtasks ?? []), { id: uid(), title: subText.trim(), done: false }];
    if (!payload.time) payload.remindBefore = -1;
    if (existing) editTask(existing.id, payload);
    else createTask(payload as Task);
    haptic('success');
    close();
  };

  const timeOptions = ['07:00', '08:00', '09:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '21:00'];

  const aiBreakDown = async () => {
    if (!f.title) return;
    if (!(await hasAI())) return toast(t('aiNotSet'));
    setBusy(true);
    try {
      const subs = await breakDownTask(f.title);
      set({ subtasks: [...(f.subtasks ?? []), ...subs.map((s) => ({ id: uid(), title: s, done: false }))] });
    } catch (e: any) {
      toast(e?.message ?? t('error'));
    } finally {
      setBusy(false);
    }
  };

  const dateChips: { key: string | null; label: string }[] = [
    { key: todayKey(), label: t('today') },
    { key: addDaysKey(todayKey(), 1), label: t('tomorrow') },
    { key: addDaysKey(todayKey(), 7), label: t('nextWeek') },
    { key: null, label: t('noDate') },
  ];

  return (
    <Sheet
      visible
      onClose={save}
      title={existing ? t('editTask') : t('newTask')}
      right={existing ? <IconBtn name="trash-outline" size={18} color={c.danger} onPress={() => { removeTask(existing.id); close(); }} label={t('delete')} style={{ marginRight: 8 }} /> : null}>
      <Field value={f.title ?? ''} onChangeText={(v) => set({ title: v })} placeholder={t('title')} autoFocus={!existing} style={{ fontSize: 17, fontWeight: '600' }} right={<MicButton size={16} onText={(s) => set({ title: s })} />} />

      <Txt v="label">{t('date')}</Txt>
      <Row style={{ flexWrap: 'wrap' }} gap={8}>
        {dateChips.map((d) => (
          <Chip key={d.label} label={d.label} active={f.date === d.key} onPress={() => set({ date: d.key })} />
        ))}
        <Field value={f.date ?? ''} onChangeText={(v) => /^\d{4}-\d{2}-\d{2}$/.test(v) ? set({ date: v }) : setF((x) => ({ ...x, date: v }))} placeholder="YYYY-MM-DD" style={{ width: 120, minHeight: 36 }} />
      </Row>

      <Txt v="label">{t('time')}</Txt>
      <Row style={{ flexWrap: 'wrap' }} gap={8}>
        <Chip label={t('anytime')} active={!f.time} onPress={() => set({ time: undefined, remindBefore: -1 })} />
        {timeOptions.map((tm) => (
          <Chip key={tm} label={tm} active={f.time === tm} onPress={() => set({ time: tm, remindBefore: f.remindBefore != null && f.remindBefore >= 0 ? f.remindBefore : defRemind })} />
        ))}
        <Field
          value={f.time ?? ''}
          onChangeText={(v) => setF((x) => ({ ...x, time: v || undefined }))}
          onBlur={() => {
            const m = /^(\d{1,2})[:.]?(\d{2})$/.exec(f.time ?? '');
            if (m) set({ time: `${m[1].padStart(2, '0')}:${m[2]}`, remindBefore: (f.remindBefore ?? -1) >= 0 ? f.remindBefore : defRemind });
          }}
          placeholder="HH:MM"
          style={{ width: 80, minHeight: 34 }}
        />
      </Row>

      {f.time ? (
        <>
          <Txt v="label">{t('duration')}</Txt>
          <Row style={{ flexWrap: 'wrap' }} gap={8}>
            {DURATIONS.map((d) => (
              <Chip key={d} small label={`${d}m`} active={f.durationMin === d} onPress={() => set({ durationMin: f.durationMin === d ? undefined : d })} />
            ))}
          </Row>
          <Txt v="label">{t('reminder')}</Txt>
          <Row style={{ flexWrap: 'wrap' }} gap={8}>
            {REMINDERS.map((r) => (
              <Chip
                key={r}
                small
                icon={r >= 0 ? 'notifications-outline' : undefined}
                label={r < 0 ? t('noReminder') : r === 0 ? t('atTime') : r === 1440 ? '1d' : r >= 60 ? `${r / 60}h` : t('minBefore', { n: r })}
                active={(f.remindBefore ?? -1) === r}
                onPress={() => set({ remindBefore: r })}
              />
            ))}
          </Row>
        </>
      ) : null}

      <Txt v="label">{t('repeat')}</Txt>
      <Row style={{ flexWrap: 'wrap' }} gap={8}>
        {REPEATS.map((r) => (
          <Chip key={r} small label={t(r === 'none' ? 'never' : (r as TKey))} active={f.repeat === r} onPress={() => set({ repeat: r })} />
        ))}
      </Row>

      <Txt v="label">{t('calendar')}</Txt>
      <Row style={{ flexWrap: 'wrap' }} gap={8}>
        {CALS.map((k) => (
          <Chip key={k} small label={t(k)} color={CAL_COLORS[k]} icon="ellipse" active={f.calendar === k} onPress={() => set({ calendar: k })} />
        ))}
      </Row>

      <Row style={{ flexWrap: 'wrap' }} gap={8}>
        <Chip icon="star" label={t('mit')} active={!!f.mit} color={c.gold} onPress={() => set({ mit: !f.mit })} />
        <Chip icon="alert-circle-outline" label={t('important')} active={!!f.important} color={c.warn} onPress={() => set({ important: !f.important })} />
        <Chip icon="flash-outline" label={t('urgent')} active={!!f.urgent} color={c.danger} onPress={() => set({ urgent: !f.urgent })} />
      </Row>

      <Row style={{ justifyContent: 'space-between' }}>
        <Txt v="label">{t('subtasks')}</Txt>
        <Pressable onPress={aiBreakDown} disabled={busy}>
          {busy ? <ActivityIndicator color={c.accent} size="small" /> : <Txt v="caption" color={c.accent}>✨ {t('breakDown')}</Txt>}
        </Pressable>
      </Row>
      {(f.subtasks ?? []).map((s) => (
        <Row key={s.id}>
          <Check done={s.done} onPress={() => set({ subtasks: f.subtasks!.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)) })} />
          <Txt style={{ flex: 1, textDecorationLine: s.done ? 'line-through' : 'none' }}>{s.title}</Txt>
          <IconBtn name="close" size={14} onPress={() => set({ subtasks: f.subtasks!.filter((x) => x.id !== s.id) })} label={t('delete')} />
        </Row>
      ))}
      <Field
        value={subText}
        onChangeText={setSubText}
        placeholder={t('addSubtask')}
        onSubmitEditing={() => {
          if (!subText.trim()) return;
          set({ subtasks: [...(f.subtasks ?? []), { id: uid(), title: subText.trim(), done: false }] });
          setSubText('');
        }}
        submitBehavior="blurAndSubmit"
      />

      <Field label={`🧭 ${t('ifThen')}`} value={f.ifThen ?? ''} onChangeText={(v) => set({ ifThen: v })} placeholder={t('ifThenHint')} multiline />
      <Field label={t('details')} value={f.notes ?? ''} onChangeText={(v) => set({ notes: v })} multiline style={{ minHeight: 70, textAlignVertical: 'top' }} />

      {goals.length ? (
        <>
          <Txt v="label">{t('linkGoal')}</Txt>
          <Row style={{ flexWrap: 'wrap' }} gap={8}>
            <Chip small label={t('none')} active={!f.goalId} onPress={() => set({ goalId: undefined })} />
            {goals.map((g) => (
              <Chip key={g.id} small label={g.title} active={f.goalId === g.id} onPress={() => set({ goalId: g.id })} />
            ))}
          </Row>
        </>
      ) : null}

      {existing ? <Toggle label={t('done')} value={!!f.done} onChange={(v) => set({ done: v, doneAt: v ? new Date().toISOString() : undefined })} /> : null}

      <Btn title={t('save')} icon="checkmark" onPress={save} />
    </Sheet>
  );
}

// ---------- Toast ----------
export function ToastHost() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const toastState = useUI((s) => s.toast);
  const op = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    if (!toastState) return;
    op.setValue(0);
    Animated.sequence([
      Animated.timing(op, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.delay(2600),
      Animated.timing(op, { toValue: 0, duration: 250, useNativeDriver: true }),
    ]).start();
  }, [toastState?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!toastState) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: insets.top + 8,
        alignSelf: 'center',
        maxWidth: '92%',
        zIndex: 1000,
        opacity: op,
        transform: [{ translateY: op.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) }],
        backgroundColor: c.sheet,
        borderColor: c.border,
        borderWidth: 1,
        borderRadius: 18,
        paddingHorizontal: 16,
        paddingVertical: 12,
        shadowColor: '#000',
        shadowOpacity: 0.25,
        shadowRadius: 16,
        elevation: 8,
      }}>
      <Txt>{toastState.text}</Txt>
    </Animated.View>
  );
}
