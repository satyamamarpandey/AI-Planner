/**
 * The voice assistant: a full-screen HUD with a voice-reactive orb, live transcript and conversation,
 * a floating orb button on every tab, and an optional wake phrase ("Hey Lumi") while the app is open.
 */
import { router } from 'expo-router';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { useT } from '../i18n';
import { hasAI } from '../lib/assistant';
import { buildBriefing, runCommand } from '../lib/jarvis';
import { haptic } from '../lib/tasks';
import { isSpeaking, onRecognizerFree, onSpeakingChange, recognizerBusy, speak, stopSpeaking, useVoice, voiceSupported } from '../lib/voice';
import { useData } from '../store/data';
import { openJarvis, useUI } from '../store/ui';
import { Icon } from './ui';

const HUD = {
  bg: '#040a14',
  bg2: '#0a1a2c',
  cyan: '#53e0ff',
  cyanDim: 'rgba(83,224,255,0.35)',
  text: '#e8f7ff',
  sub: 'rgba(200,235,255,0.65)',
  bubble: 'rgba(83,224,255,0.08)',
  user: 'rgba(255,255,255,0.10)',
  border: 'rgba(83,224,255,0.25)',
};

type Phase = 'idle' | 'listening' | 'thinking' | 'speaking';
interface Msg {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  applied?: string[];
}

// The conversation survives closing and reopening the overlay during this app session.
let memory: Msg[] = [];
let msgSeq = 0;
let muted = false;

const AnimatedView = Animated.View;

/** Arc-reactor style orb. Pulses with the microphone level and spins while thinking. */
function Orb({ phase, level, size }: { phase: Phase; level: number; size: number }) {
  const spin = useState(() => new Animated.Value(0))[0];
  const pulse = useState(() => new Animated.Value(0))[0];
  const lvl = useState(() => new Animated.Value(0))[0];

  useEffect(() => {
    const a = Animated.loop(Animated.timing(spin, { toValue: 1, duration: phase === 'thinking' ? 1400 : 9000, easing: Easing.linear, useNativeDriver: true }));
    spin.setValue(0);
    a.start();
    return () => a.stop();
  }, [phase, spin]);

  useEffect(() => {
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: phase === 'speaking' ? 420 : 1600, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: phase === 'speaking' ? 420 : 1600, useNativeDriver: true }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [phase, pulse]);

  useEffect(() => {
    Animated.timing(lvl, { toValue: level, duration: 110, useNativeDriver: true }).start();
  }, [level, lvl]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const rotateBack = spin.interpolate({ inputRange: [0, 1], outputRange: ['360deg', '0deg'] });
  const coreScale = Animated.add(pulse.interpolate({ inputRange: [0, 1], outputRange: [0.94, phase === 'speaking' ? 1.1 : 1.03] }), lvl.interpolate({ inputRange: [0, 1], outputRange: [0, 0.35] }));
  const glow = phase === 'listening' ? 1 : phase === 'idle' ? 0.55 : 0.85;
  const r = size / 2;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} pointerEvents="none">
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Defs>
          <RadialGradient id="halo" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={HUD.cyan} stopOpacity={0.45 * glow} />
            <Stop offset="0.55" stopColor={HUD.cyan} stopOpacity={0.12 * glow} />
            <Stop offset="1" stopColor={HUD.cyan} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={r} cy={r} r={r} fill="url(#halo)" />
      </Svg>
      <AnimatedView style={{ position: 'absolute', transform: [{ rotate }] }}>
        <Svg width={size * 0.86} height={size * 0.86}>
          <Circle cx={size * 0.43} cy={size * 0.43} r={size * 0.4} stroke={HUD.cyan} strokeOpacity={0.55} strokeWidth={2} strokeDasharray={`${size * 0.09} ${size * 0.035}`} fill="none" />
        </Svg>
      </AnimatedView>
      <AnimatedView style={{ position: 'absolute', transform: [{ rotate: rotateBack }] }}>
        <Svg width={size * 0.66} height={size * 0.66}>
          <Circle cx={size * 0.33} cy={size * 0.33} r={size * 0.3} stroke={HUD.cyan} strokeOpacity={0.8} strokeWidth={size * 0.035} strokeDasharray={`${size * 0.03} ${size * 0.022}`} fill="none" />
        </Svg>
      </AnimatedView>
      <AnimatedView style={{ transform: [{ scale: coreScale }] }}>
        <Svg width={size * 0.4} height={size * 0.4}>
          <Defs>
            <RadialGradient id="core" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor="#ffffff" stopOpacity={1} />
              <Stop offset="0.45" stopColor={HUD.cyan} stopOpacity={0.95} />
              <Stop offset="1" stopColor={HUD.cyan} stopOpacity={0.15} />
            </RadialGradient>
          </Defs>
          <Circle cx={size * 0.2} cy={size * 0.2} r={size * 0.2} fill="url(#core)" />
        </Svg>
      </AnimatedView>
    </View>
  );
}

// Chips show translated text but send a canonical command the offline router always understands.
const SUGGESTIONS = [
  ['jvSugBrief', 'brief me'],
  ['jvSugMoney', 'how much money is left'],
  ['jvSugGroceries', "what's on my grocery list"],
  ['jvSugTomorrow', "what's tomorrow"],
] as const;

export function JarvisOverlay() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const jarvis = useUI((s) => s.jarvis);
  const close = useUI((s) => s.closeJarvis);
  const voice = useData((s) => s.data?.settings.voice);
  const name = voice?.assistantName || 'Lumi';
  const [rawPhase, setPhase] = useState<Phase>('idle');
  const [level, setLevel] = useState(0);
  const [msgs, setMsgs] = useState<Msg[]>(memory);
  const [text, setText] = useState('');
  const handsFree = voice?.handsFree ?? true;
  const [mute, setMute] = useState(muted);
  const [ai, setAI] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const alive = useRef(false);
  const busy = useRef(false);
  const handleRef = useRef<(input: string) => void>(() => {});

  const push = useCallback((m: Omit<Msg, 'id'>) => {
    memory = [...memory, { ...m, id: ++msgSeq }].slice(-30);
    setMsgs(memory);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
  }, []);

  const lang = t.language.speech;
  const v = useVoice(
    lang,
    (heard) => {
      if (alive.current) handleRef.current(heard);
    },
    { onVolume: setLevel, contextual: [name, `hey ${name}`, 'groceries', 'skincare', 'stop'] },
  );

  // The recognizer owns the "listening" state; everything else is ours.
  const phase: Phase = v.listening ? 'listening' : rawPhase === 'listening' ? 'idle' : rawPhase;

  const say = useCallback(
    async (reply: string) => {
      if (mute || !reply) return;
      setPhase('speaking');
      await speak(reply, lang, voice?.rate ?? 1);
    },
    [mute, lang, voice?.rate],
  );

  const listen = useCallback(async () => {
    if (!alive.current) return;
    stopSpeaking();
    haptic();
    const ok = await v.start();
    if (!ok) setPhase('idle');
  }, [v]);

  /** `shown` lets a chip display its translated label while sending a canonical command. */
  const handle = async (input: string, shown?: string) => {
      const q = input.trim();
      if (!q || busy.current) return;
      busy.current = true;
      push({ role: 'user', text: shown ?? q });
      setPhase('thinking');
      try {
        const history = memory.slice(-7, -1).map((m) => ({ role: m.role, text: m.text }));
        const res = await runCommand(q, { assistantName: name, history });
        push({ role: 'assistant', text: res.reply, applied: res.applied });
        busy.current = false;
        const leaving = !!res.route || !!res.focus;
        if (leaving) {
          close();
          if (res.focus) router.push({ pathname: '/focus', params: { taskId: res.focus.taskId ?? '', minutes: String(res.focus.minutes ?? '') } });
          else if (res.route) router.navigate(res.route as any);
          speak(res.reply, lang, voice?.rate ?? 1);
          return;
        }
        await say(res.reply);
        if (!alive.current) return;
        setPhase('idle');
        if (res.stop) {
          close();
          return;
        }
        if (handsFree && voiceSupported()) listen();
      } catch (e: any) {
        busy.current = false;
        push({ role: 'assistant', text: e?.message ?? t('error') });
        setPhase('idle');
      }
  };
  useLayoutEffect(() => {
    handleRef.current = handle;
  });

  // Open / intents
  useEffect(() => {
    alive.current = jarvis.open;
    if (!jarvis.open) {
      v.abort();
      stopSpeaking();
      return;
    }
    hasAI().then(setAI);
    const intent = jarvis.intent;
    const run = async () => {
      setPhase('idle');
      if (intent?.kind === 'briefing') {
        const b = buildBriefing();
        push({ role: 'assistant', text: b });
        await say(b);
        setPhase('idle');
        if (alive.current && (voice?.handsFree ?? true) && voiceSupported()) listen();
      } else if (intent?.kind === 'say') {
        push({ role: 'assistant', text: intent.text });
        await say(intent.text);
        setPhase('idle');
      } else if (intent?.kind === 'run') {
        handle(intent.text);
      } else if (voiceSupported()) {
        listen();
      }
    };
    const id = setTimeout(run, 250);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jarvis.open, jarvis.key]);

  const submitText = () => {
    const q = text.trim();
    if (!q) return;
    setText('');
    v.abort();
    handle(q);
  };

  const orbTap = () => {
    if (phase === 'speaking') {
      stopSpeaking();
      setPhase('idle');
      return;
    }
    if (phase === 'listening') v.stop();
    else if (phase === 'idle') listen();
  };

  const status =
    phase === 'listening' ? t('jvListening') : phase === 'thinking' ? t('jvThinking') : phase === 'speaking' ? t('jvSpeaking') : voiceSupported() ? t('jvIdle') : t('jvVoiceUnavailable');
  const orbSize = Math.min(width * 0.62, height * 0.32, 300);
  const compact = height < 640;

  return (
    <Modal visible={jarvis.open} animationType="fade" transparent={false} onRequestClose={close} statusBarTranslucent supportedOrientations={['portrait', 'landscape']}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: HUD.bg }}>
        <View style={{ position: 'absolute', inset: 0, backgroundColor: HUD.bg2, opacity: 0.6 }} pointerEvents="none" />
        <View style={{ flex: 1, paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 12), paddingHorizontal: 16, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
          {/* Header */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ color: HUD.cyan, fontWeight: '800', letterSpacing: 3, fontSize: 13 }}>{name.toUpperCase()}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <HudChip
                label={t('jvHandsFree')}
                icon={handsFree ? 'repeat' : 'repeat-outline'}
                active={handsFree}
                onPress={() => {
                  useData.getState().setSettings({ voice: { ...useData.getState().data!.settings.voice, handsFree: !handsFree } });
                }}
              />
              <HudIcon
                name={mute ? 'volume-mute' : 'volume-high'}
                label="mute"
                onPress={() => {
                  muted = !mute;
                  setMute(!mute);
                  if (!mute) stopSpeaking();
                }}
              />
              <HudIcon name="close" label="close" onPress={close} />
            </View>
          </View>

          {/* Orb */}
          <Pressable onPress={orbTap} accessibilityRole="button" accessibilityLabel={status} style={{ alignItems: 'center', marginTop: compact ? 4 : 16 }}>
            <Orb phase={phase} level={level} size={compact ? orbSize * 0.7 : orbSize} />
          </Pressable>
          <Text style={{ color: HUD.sub, textAlign: 'center', marginTop: 4, fontSize: 13 }}>{status}</Text>
          {v.partial ? (
            <Text style={{ color: HUD.text, textAlign: 'center', marginTop: 8, fontSize: 18, fontWeight: '600' }} numberOfLines={3}>
              “{v.partial}”
            </Text>
          ) : null}
          {v.error && v.error !== 'unavailable' ? <Text style={{ color: '#ff9aa8', textAlign: 'center', marginTop: 6, fontSize: 12 }}>{v.error === 'permission' ? t('micPermission') : v.error}</Text> : null}

          {/* Conversation */}
          <ScrollView ref={scroll} style={{ flex: 1, marginTop: 10 }} contentContainerStyle={{ gap: 8, paddingBottom: 8, flexGrow: 1, justifyContent: msgs.length ? 'flex-end' : 'center' }} keyboardShouldPersistTaps="handled">
            {msgs.length === 0 ? (
              <View style={{ gap: 8, alignItems: 'center', paddingHorizontal: 8 }}>
                <Text style={{ color: HUD.sub, textAlign: 'center', fontSize: 13, lineHeight: 19 }}>{t('jvHint')}</Text>
                {!ai ? <Text style={{ color: HUD.sub, textAlign: 'center', fontSize: 12, opacity: 0.8 }}>{t('jvOffline')}</Text> : null}
              </View>
            ) : (
              msgs.map((m) => (
                <View key={m.id} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '88%', backgroundColor: m.role === 'user' ? HUD.user : HUD.bubble, borderColor: m.role === 'user' ? 'transparent' : HUD.border, borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 }}>
                  <Text style={{ color: HUD.text, fontSize: 15, lineHeight: 21 }}>{m.text}</Text>
                  {m.applied?.length ? <Text style={{ color: HUD.cyan, fontSize: 12, marginTop: 4, lineHeight: 18 }}>{m.applied.join('\n')}</Text> : null}
                </View>
              ))
            )}
          </ScrollView>

          {/* Quick suggestions */}
          {msgs.length === 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 6 }} style={{ flexGrow: 0 }}>
              {SUGGESTIONS.map(([key, cmd]) => (
                <HudChip key={key} label={t(key)} onPress={() => handle(cmd, t(key))} />
              ))}
            </ScrollView>
          ) : null}

          {/* Composer */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: HUD.border, borderRadius: 999, paddingLeft: 16, paddingRight: 6, paddingVertical: 4, marginTop: 6 }}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={t('jvTypeHere')}
              placeholderTextColor={HUD.sub}
              style={{ flex: 1, minWidth: 0, color: HUD.text, fontSize: 15, minHeight: 42 }}
              onSubmitEditing={submitText}
              onFocus={() => v.abort()}
              returnKeyType="send"
              submitBehavior="submit"
            />
            {text ? (
              <HudIcon name="arrow-up" label={t('add')} onPress={submitText} solid />
            ) : (
              <HudIcon name={phase === 'listening' ? 'stop' : 'mic'} label={t('jvTalk', { name })} onPress={orbTap} solid />
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function HudIcon({ name, onPress, label, solid }: { name: React.ComponentProps<typeof Icon>['name']; onPress: () => void; label: string; solid?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => ({ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: solid ? HUD.cyan : 'rgba(255,255,255,0.06)', borderWidth: solid ? 0 : 1, borderColor: HUD.border, opacity: pressed ? 0.7 : 1 })}>
      <Icon name={name} size={19} color={solid ? HUD.bg : HUD.text} />
    </Pressable>
  );
}

function HudChip({ label, onPress, icon, active }: { label: string; onPress: () => void; icon?: React.ComponentProps<typeof Icon>['name']; active?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: active ? HUD.cyan : HUD.border, backgroundColor: active ? 'rgba(83,224,255,0.15)' : 'rgba(255,255,255,0.04)', opacity: pressed ? 0.7 : 1 })}>
      {icon ? <Icon name={icon} size={15} color={active ? HUD.cyan : HUD.text} /> : null}
      <Text style={{ color: active ? HUD.cyan : HUD.text, fontSize: 13, fontWeight: '600' }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Floating orb button shown on every tab. Tap: talk. Long-press: spoken briefing. */
export function JarvisButton({ bottom, right = 16 }: { bottom: number; right?: number }) {
  const t = useT();
  const name = useData((s) => s.data?.settings.voice.assistantName) || 'Lumi';
  const pulse = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1800, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 1800, useNativeDriver: true }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [pulse]);
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] });
  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] });
  return (
    <View style={{ position: 'absolute', right, bottom, zIndex: 50 }} pointerEvents="box-none">
      <AnimatedView style={{ position: 'absolute', width: 60, height: 60, borderRadius: 30, backgroundColor: HUD.cyan, opacity, transform: [{ scale }] }} pointerEvents="none" />
      <Pressable
        onPress={() => {
          haptic();
          openJarvis({ kind: 'listen' });
        }}
        onLongPress={() => {
          haptic();
          openJarvis({ kind: 'briefing' });
        }}
        accessibilityRole="button"
        accessibilityLabel={t('jvTalk', { name })}
        accessibilityHint={t('jvLongPressHint')}
        style={({ pressed }) => ({ width: 60, height: 60, borderRadius: 30, backgroundColor: HUD.bg, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: HUD.cyan, opacity: pressed ? 0.85 : 1, shadowColor: HUD.cyan, shadowOpacity: 0.6, shadowRadius: 14, shadowOffset: { width: 0, height: 0 }, elevation: 8 })}>
        <Orb phase="idle" level={0} size={50} />
      </Pressable>
    </View>
  );
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Listens for "Hey <name>" while the app is open and the overlay is closed.
 * Phones do not allow apps to use the microphone in the background, so this only works on screen.
 */
export function WakeWordListener() {
  const t = useT();
  const enabled = useData((s) => !!s.data?.settings.voice.wakeWord);
  const name = useData((s) => s.data?.settings.voice.assistantName) || 'Lumi';
  const open = useUI((s) => s.jarvis.open);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const fails = useRef(0);
  const re = useMemo(() => new RegExp(`(?:^|\\b)(?:hey|hi|hello|ok|okay|hai|he|oye|suno|oi|ey)?\\s*${escapeRe(name)}\\b[,.!]?\\s*(.*)$`, 'i'), [name]);

  const v = useVoice(
    t.language.speech,
    (heard) => {
      const m = re.exec(heard);
      if (!m) return;
      const rest = (m[1] || '').trim();
      fails.current = 0;
      // Opening the overlay stops this listener (shouldRun → false) and hands the mic over.
      openJarvis(rest.split(/\s+/).length >= 2 ? { kind: 'run', text: rest } : { kind: 'listen' });
    },
    { continuous: true, contextual: [name, `hey ${name}`] },
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => sub.remove();
  }, []);

  const shouldRun = enabled && active && !open && voiceSupported() && Platform.OS !== 'web';

  // Keep (re)starting the continuous recognizer while allowed. Back off after repeated failures.
  useEffect(() => {
    if (!shouldRun) {
      v.abort();
      return;
    }
    let timer: ReturnType<typeof setTimeout> | null = null;
    const tryStart = () => {
      if (timer) clearTimeout(timer);
      const delay = Math.min(30000, 700 * 2 ** Math.min(fails.current, 6));
      timer = setTimeout(async () => {
        if (recognizerBusy() || isSpeaking()) return;
        const ok = await v.start();
        fails.current = ok ? 0 : fails.current + 1;
      }, delay);
    };
    if (!v.listening) tryStart();
    const offFree = onRecognizerFree(tryStart);
    const offSpeak = onSpeakingChange((s) => !s && tryStart());
    return () => {
      if (timer) clearTimeout(timer);
      offFree();
      offSpeak();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldRun, v.listening]);

  useEffect(() => {
    if (v.error === 'permission') useData.getState().setSettings({ voice: { ...useData.getState().data!.settings.voice, wakeWord: false } });
  }, [v.error]);

  return null;
}
