import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MicButton } from '../../components/tasks';
import { Backdrop, Btn, Chip, IconBtn, Row, Txt } from '../../components/ui';
import { useT } from '../../i18n';
import { askCoach, getCoach, hasAI, type CoachId } from '../../lib/assistant';
import { AIError } from '../../lib/ai';
import type { ChatMessage } from '../../lib/types';
import { speak, stopSpeaking } from '../../lib/voice';
import { EMPTY_LIST, useData } from '../../store/data';
import { useTheme } from '../../theme';

const STARTERS: Record<string, string[]> = {
  planner: ['Plan my day', 'Plan my week around my goals', 'I feel overwhelmed, help me prioritize', 'What should I do right now?'],
  sleep: ['Why am I tired even after 8 hours?', 'Build me a wind-down routine', 'How do I fix my sleep schedule?'],
  food: ['Ideas for a high-protein breakfast', 'How do I stop sugar cravings at night?', 'Plan healthy meals for this week and fill my grocery list', 'What can I cook with what is on my list?'],
  fitness: ['Give me a 15-minute home workout', 'Schedule 3 workouts this week', 'How do I start running?'],
  focus: ["I keep procrastinating on my top task", 'Set up a deep work block for me', 'Start a 25-minute focus session'],
  mind: ['I feel anxious right now', 'Guide me through a 2-minute breathing exercise', 'Help me reframe a bad day'],
  money: ['Help me make a simple budget', 'How much should my emergency fund be?', 'Create a savings goal for me', 'Where is my money going this month?', 'Help me cut spending by 10%'],
  stars: ["What's my horoscope today?"],
};

export default function CoachChat() {
  const { id, q } = useLocalSearchParams<{ id: string; q?: string }>();
  const coach = getCoach(id);
  const t = useT();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const msgs = useData((s) => s.data!.chats[coach.id] ?? EMPTY_LIST);
  const speakReplies = useData((s) => s.data!.settings.speakReplies);
  const push = useData((s) => s.pushChat);
  const clear = useData((s) => s.clearChat);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(true);
  const [speaking, setSpeaking] = useState(speakReplies);
  const list = useRef<FlatList<ChatMessage>>(null);
  const sentQuick = useRef(false);

  useEffect(() => {
    hasAI().then(setReady);
    return () => {
      stopSpeaking();
    };
  }, []);

  const send = async (value: string, viaVoice = false) => {
    const v = value.trim();
    if (!v || busy) return;
    setText('');
    push(coach.id, { role: 'user', text: v });
    setBusy(true);
    try {
      const history = [...(useData.getState().data!.chats[coach.id] ?? [])].map((m) => ({ role: m.role, text: m.text }));
      const r = await askCoach(coach.id as CoachId, history);
      push(coach.id, { role: 'assistant', text: r.reply || '✓', actions: r.applied });
      if ((speaking || viaVoice) && r.reply) speak(r.reply, t.language.speech);
      if (r.focus) router.push({ pathname: '/focus', params: { taskId: r.focus.taskId ?? '', minutes: String(r.focus.minutes ?? '') } });
    } catch (e: any) {
      const msg = e instanceof AIError && e.message === 'NO_KEY' ? t('aiNotSet') : `⚠️ ${e?.message ?? t('error')}`;
      push(coach.id, { role: 'assistant', text: msg });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (q === 'quick' && !sentQuick.current && ready) {
      sentQuick.current = true;
      send('Give me a quick workout I can do right now based on my energy today, and add it to my plan.');
    }
  }, [q, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={{ flex: 1 }}>
      <Backdrop />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <Row style={{ paddingTop: insets.top + 8, paddingLeft: insets.left + 14, paddingRight: insets.right + 14, paddingBottom: 10 }}>
          <IconBtn name="chevron-back" size={18} onPress={() => router.back()} />
          <LinearGradient colors={coach.colors} style={{ width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 20 }}>{coach.emoji}</Text>
          </LinearGradient>
          <View style={{ flex: 1 }}>
            <Txt v="h3">{t(coach.name)}</Txt>
            <Txt v="caption" numberOfLines={1}>
              {busy ? t('thinking') : t(coach.desc)}
            </Txt>
          </View>
          <IconBtn name={speaking ? 'volume-high' : 'volume-mute'} size={18} active={speaking} onPress={() => { if (speaking) stopSpeaking(); setSpeaking(!speaking); }} label={t('speakReplies')} />
          <IconBtn name="trash-outline" size={18} onPress={() => clear(coach.id)} label={t('clearChat')} />
        </Row>

        {!ready ? (
          <View style={{ padding: 16, gap: 10 }}>
            <Txt>{t('aiNotSet')}</Txt>
            <Btn title={t('setupAI')} icon="key-outline" onPress={() => router.push('/me')} />
          </View>
        ) : null}

        <FlatList
          ref={list}
          data={msgs}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 14, gap: 10, maxWidth: 820, width: '100%', alignSelf: 'center', flexGrow: 1 }}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', gap: 10, paddingTop: 40 }}>
              <Text style={{ fontSize: 48 }}>{coach.emoji}</Text>
              <Txt v="sub" style={{ textAlign: 'center' }}>
                {t(coach.desc)}
              </Txt>
            </View>
          }
          renderItem={({ item }) => <Bubble m={item} />}
          ListFooterComponent={busy ? <ActivityIndicator color={c.accent} style={{ alignSelf: 'flex-start', margin: 8 }} /> : undefined}
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 14, paddingBottom: 8 }} style={{ flexGrow: 0 }}>
          {(STARTERS[coach.id] ?? []).map((s) => (
            <Chip key={s} small label={s} onPress={() => send(s)} />
          ))}
        </ScrollView>

        <Row style={{ paddingLeft: insets.left + 14, paddingRight: insets.right + 14, paddingBottom: insets.bottom + 10, paddingTop: 4, maxWidth: 820, width: '100%', alignSelf: 'center' }}>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', backgroundColor: c.inputBg, borderRadius: 24, borderWidth: 1, borderColor: c.border, paddingHorizontal: 14 }}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={t('askAnything')}
              placeholderTextColor={c.faint}
              multiline
              style={{ flex: 1, minWidth: 0, color: c.text, fontSize: 15, minHeight: 46, maxHeight: 140, paddingVertical: 12 }}
            />
          </View>
          {text.trim() ? <IconBtn name="arrow-up" size={20} active onPress={() => send(text)} label={t('add')} /> : <MicButton size={20} onText={(s) => send(s, true)} />}
        </Row>
      </KeyboardAvoidingView>
    </View>
  );
}

function Bubble({ m }: { m: ChatMessage }) {
  const c = useTheme();
  const t = useT();
  const mine = m.role === 'user';
  return (
    <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '86%', gap: 6 }}>
      <Pressable
        onLongPress={() => speak(m.text, t.language.speech)}
        style={{
          backgroundColor: mine ? c.accent + (c.dark ? '44' : '33') : c.cardStrong,
          borderRadius: 20,
          borderBottomRightRadius: mine ? 6 : 20,
          borderBottomLeftRadius: mine ? 20 : 6,
          paddingHorizontal: 14,
          paddingVertical: 10,
          borderWidth: 1,
          borderColor: c.border,
        }}>
        <Txt selectable>{m.text}</Txt>
      </Pressable>
      {m.actions?.length ? (
        <View style={{ backgroundColor: c.card, borderRadius: 14, padding: 10, gap: 4, borderWidth: 1, borderColor: c.good + '55' }}>
          <Txt v="label" color={c.good}>
            {t('actionsApplied')}
          </Txt>
          {m.actions.map((a, i) => (
            <Txt key={i} v="caption">
              {a}
            </Txt>
          ))}
        </View>
      ) : null}
    </View>
  );
}
