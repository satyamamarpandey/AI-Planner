import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { TaskRow } from '../components/tasks';
import { Btn, Chip, Field, Glass, IconBtn, Row, Screen, Txt } from '../components/ui';
import { useT } from '../i18n';
import { askCoach, hasAI, PROMPTS } from '../lib/assistant';
import { addDaysKey, todayKey } from '../lib/date';
import { editTask, haptic } from '../lib/tasks';
import { EMPTY_DAY, useData } from '../store/data';
import { toast } from '../store/ui';
import { useTheme } from '../theme';

export default function Review() {
  const t = useT();
  const c = useTheme();
  const today = todayKey();
  const tomorrow = addDaysKey(today, 1);
  const tasks = useData((s) => s.data!.tasks);
  const day = useData((s) => s.data!.days[today] ?? EMPTY_DAY);
  const updateDay = useData((s) => s.updateDay);
  const [insight, setInsight] = useState('');
  const [busy, setBusy] = useState<'day' | 'week' | null>(null);

  const done = tasks.filter((x) => x.date === today && x.done);
  const unfinished = tasks.filter((x) => !x.done && x.date && x.date <= today);
  const tomorrowCandidates = tasks.filter((x) => !x.done && (x.date === tomorrow || (x.date && x.date <= today) || !x.date));
  const tomorrowMits = tasks.filter((x) => x.date === tomorrow && x.mit && !x.done);

  const carry = () => {
    unfinished.forEach((x) => editTask(x.id, { date: tomorrow, mit: false }));
    haptic('success');
  };

  const toggleMit = (id: string) => {
    const x = tasks.find((y) => y.id === id)!;
    if (x.date === tomorrow && x.mit) return editTask(id, { mit: false });
    if (tomorrowMits.length >= 3) return toast(t('top3Hint'));
    editTask(id, { date: tomorrow, mit: true });
  };

  const ai = async (kind: 'day' | 'week') => {
    if (!(await hasAI())) return toast(t('aiNotSet'));
    setBusy(kind);
    try {
      const r = await askCoach('planner', [{ role: 'user', text: kind === 'day' ? PROMPTS.dailyInsight() : PROMPTS.weeklyReview() }]);
      setInsight([r.reply, ...r.applied].join('\n'));
    } catch (e: any) {
      toast(e?.message ?? t('error'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen tabBar={false}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Txt v="h1">🌙 {t('reviewTitle')}</Txt>
          <Txt v="sub">{t('reviewSub')}</Txt>
        </View>
        <IconBtn name="close" size={18} onPress={() => router.back()} label={t('close')} />
      </Row>

      <Glass style={{ gap: 2 }}>
        <Txt v="label" color={c.good}>
          ✓ {t('completed')} · {done.length}
        </Txt>
        {done.map((x) => (
          <TaskRow key={x.id} task={x} />
        ))}
      </Glass>

      {unfinished.length ? (
        <Glass style={{ gap: 6 }}>
          <Txt v="label" color={c.warn}>
            ○ {t('unfinished')} · {unfinished.length}
          </Txt>
          {unfinished.map((x) => (
            <TaskRow key={x.id} task={x} showDate />
          ))}
          <Btn small kind="soft" icon="arrow-forward" title={t('carryOver')} onPress={carry} />
        </Glass>
      ) : null}

      <Glass style={{ gap: 12 }}>
        <Field label={`🏆 ${t('wins')}`} value={day.wins ?? ''} onChangeText={(v) => updateDay(today, { wins: v })} multiline />
        <Field label={`🙏 ${t('gratitude')}`} value={day.gratitude ?? ''} onChangeText={(v) => updateDay(today, { gratitude: v })} multiline />
        <Field label={`🔁 ${t('reflection')}`} value={day.reflection ?? ''} onChangeText={(v) => updateDay(today, { reflection: v })} multiline />
      </Glass>

      <Glass style={{ gap: 10 }}>
        <Txt v="label">⭐ {t('tomorrowTop3')} · {tomorrowMits.length}/3</Txt>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {tomorrowCandidates.slice(0, 20).map((x) => (
            <Chip key={x.id} small icon={x.date === tomorrow && x.mit ? 'star' : 'star-outline'} label={x.title} active={x.date === tomorrow && x.mit} color={c.gold} onPress={() => toggleMit(x.id)} />
          ))}
        </Row>
      </Glass>

      <Row>
        <Btn kind="soft" small icon="sparkles-outline" title={t('aiSummary')} loading={busy === 'day'} onPress={() => ai('day')} style={{ flex: 1 }} />
        <Btn kind="soft" small icon="calendar-outline" title={t('weeklyReview')} loading={busy === 'week'} onPress={() => ai('week')} style={{ flex: 1 }} />
      </Row>
      {insight ? (
        <Glass strong>
          <Txt>{insight}</Txt>
        </Glass>
      ) : null}

      <Btn
        title={t('finishReview')}
        icon="moon"
        onPress={() => {
          updateDay(today, { reviewed: true });
          haptic('success');
          router.back();
        }}
      />
    </Screen>
  );
}
