import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { MicButton } from '../components/tasks';
import { Btn, Chip, Field, Glass, Row, Screen, Txt } from '../components/ui';
import { LANGUAGES, useT } from '../i18n';
import { askCoach, hasAI, PROMPTS } from '../lib/assistant';
import { ensurePermission, syncSystemNotifications } from '../lib/notifications';
import { useData } from '../store/data';
import { toast } from '../store/ui';

const STARTER_HABITS: [string, string][] = [
  ['💧', 'Drink 6 glasses of water'],
  ['📚', 'Read 10 pages'],
  ['🧠', 'Deep work 25 min'],
  ['🧘', 'Stretch 10 min'],
  ['📵', 'Phone away 30 min before bed'],
  ['🙏', 'Write 3 gratitudes'],
];

export default function Onboarding() {
  const t = useT();
  const lang = useData((s) => s.data!.settings.lang);
  const setSettings = useData((s) => s.setSettings);
  const [text, setText] = useState('');
  const [habits, setHabits] = useState<string[]>([STARTER_HABITS[0][1], STARTER_HABITS[2][1]]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');

  const finish = async () => {
    const st = useData.getState();
    const existing = new Set(st.data!.habits.map((h) => h.title.toLowerCase()));
    STARTER_HABITS.filter(([, h]) => habits.includes(h) && !existing.has(h.toLowerCase())).forEach(([emoji, title]) =>
      st.upsertHabit({ title, emoji, targetPerWeek: 7 }),
    );
    const first = useData.getState().data!.habits[0];
    if (first && !st.data!.settings.habitOfWeekId) setSettings({ habitOfWeekId: first.id });
    await ensurePermission();
    const d = useData.getState().data!;
    syncSystemNotifications(d.settings, d.habits, d.systemNotifIds).then((ids) => useData.getState().setSystemNotifIds(ids));
    router.replace('/');
  };

  const build = async () => {
    if (!text.trim()) return finish();
    setBusy(true);
    try {
      if (await hasAI()) {
        const r = await askCoach('planner', [{ role: 'user', text: PROMPTS.goalArchitect(text) }]);
        setResult([r.reply, '', ...r.applied].join('\n'));
      } else {
        text
          .split(/\n|,|;/)
          .map((s) => s.trim())
          .filter(Boolean)
          .forEach((g) => useData.getState().upsertGoal({ title: g, area: 'other', milestones: [] }));
        await finish();
      }
    } catch (e: any) {
      toast(e?.message ?? t('error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 8, marginTop: 10 }}>
        <Text style={{ fontSize: 54 }}>🪐</Text>
        <Txt v="hero" style={{ textAlign: 'center' }}>
          {t('onbTitle')}
        </Txt>
        <Txt v="sub" style={{ textAlign: 'center', maxWidth: 420 }}>
          {t('onbSub')}
        </Txt>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {LANGUAGES.map((l) => (
          <Chip key={l.code} small label={l.label} active={lang === l.code} onPress={() => setSettings({ lang: l.code })} />
        ))}
      </ScrollView>

      {result ? (
        <Glass style={{ gap: 12 }}>
          <Txt>{result}</Txt>
          <Btn title={t('done')} icon="arrow-forward" onPress={finish} />
        </Glass>
      ) : (
        <>
          <Glass style={{ gap: 12 }}>
            <Field value={text} onChangeText={setText} multiline placeholder={t('onbPlaceholder')} style={{ minHeight: 150, textAlignVertical: 'top' }} />
            <Row>
              <MicButton onText={(s) => setText((p) => (p ? `${p}\n${s}` : s))} />
              <Btn title={t('buildMyPlanner')} icon="sparkles" loading={busy} onPress={build} style={{ flex: 1 }} />
            </Row>
          </Glass>

          <Glass style={{ gap: 10 }}>
            <Txt v="label">🌱 {t('habits')}</Txt>
            <Row gap={8} style={{ flexWrap: 'wrap' }}>
              {STARTER_HABITS.map(([e, h]) => (
                <Chip key={h} icon={e} label={h} active={habits.includes(h)} onPress={() => setHabits((x) => (x.includes(h) ? x.filter((y) => y !== h) : [...x, h]))} />
              ))}
            </Row>
          </Glass>

          <Txt v="caption" style={{ textAlign: 'center' }}>
            ✨ {t('aiDesc')}
          </Txt>
          <Btn kind="ghost" title={t('skip')} onPress={finish} />
        </>
      )}
    </Screen>
  );
}
