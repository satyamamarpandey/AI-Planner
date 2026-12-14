import Constants from 'expo-constants';
import * as LocalAuthentication from 'expo-local-authentication';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import { SmartRemindersCard, TimeField, VoiceCard } from '../../components/settingsCards';
import { Btn, Chip, Field, Glass, Icon, Row, Screen, Segmented, Stepper, Toggle, Txt } from '../../components/ui';
import { LANGUAGES, useT } from '../../i18n';
import { chat, DEFAULT_MODELS, KEY_URLS, listModels, loadKey, saveKey, type ModelInfo } from '../../lib/ai';
import { addDaysKey, sleepHours, todayKey } from '../../lib/date';
import { exportCSV, exportICS, exportJSON, exportMarkdown, exportMoneyCSV, pickBackup } from '../../lib/export';
import { ensurePermission, refreshCategory, rescheduleAllTasks, sendTest, syncSystemNotifications } from '../../lib/notifications';
import type { AIProvider, Settings } from '../../lib/types';
import { useAuth } from '../../store/auth';
import { useData } from '../../store/data';
import { toast } from '../../store/ui';
import { useTheme } from '../../theme';

function confirm(title: string, message: string, onOk: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'OK', style: 'destructive', onPress: onOk },
  ]);
}

export default function Me() {
  const t = useT();
  const c = useTheme();
  const user = useAuth((s) => s.user)!;
  const s = useData((st) => st.data!.settings);
  const setSettings = useData((st) => st.setSettings);
  const [name, setName] = useState(user.name);

  const setAndSync = (patch: Partial<Settings>) => {
    setSettings(patch);
    ensurePermission().then(() => syncSystemNotifications());
  };

  const run = async (fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (e: any) {
      toast(e?.message ?? t('error'));
    }
  };

  return (
    <Screen>
      <Txt v="h1">{t('me')}</Txt>

      {/* Profile */}
      <Glass style={{ gap: 10 }}>
        <Row>
          <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: c.accent + '55', alignItems: 'center', justifyContent: 'center' }}>
            <Txt v="h2">{user.name.slice(0, 1).toUpperCase()}</Txt>
          </View>
          <View style={{ flex: 1 }}>
            <Txt v="h3">{user.name}</Txt>
            <Txt v="caption">{user.email}</Txt>
          </View>
        </Row>
        <Field label={t('name')} value={name} onChangeText={setName} onBlur={() => useAuth.getState().updateProfile(name)} />
      </Glass>

      <Insights />

      {/* Appearance & language */}
      <Glass style={{ gap: 12 }}>
        <Txt v="label">🎨 {t('appearance')}</Txt>
        <Segmented
          value={s.theme}
          onChange={(v) => setSettings({ theme: v })}
          options={[
            { value: 'dark', label: t('dark') },
            { value: 'light', label: t('light') },
            { value: 'pearl', label: t('pearl') },
            { value: 'system', label: t('system') },
          ]}
        />
        <Txt v="label">🌐 {t('language')}</Txt>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {LANGUAGES.map((l) => (
            <Chip
              key={l.code}
              label={l.label}
              active={s.lang === l.code}
              onPress={() => {
                setAndSync({ lang: l.code });
                refreshCategory(l.code);
              }}
            />
          ))}
        </Row>
      </Glass>

      <AISettings />

      {/* Reminders */}
      <Glass style={{ gap: 6 }}>
        <Txt v="label">🔔 {t('reminders')}</Txt>
        <Toggle label={`${t('morningPlan')} · ${s.morningPlanTime}`} value={s.dailyNudges} onChange={(v) => setAndSync({ dailyNudges: v })} hint={`${t('eveningReview')} · ${s.eveningReviewTime}`} />
        {s.dailyNudges ? (
          <Row>
            <View style={{ flex: 1 }}>
              <TimeField label={t('morningPlan')} value={s.morningPlanTime} onChange={(v) => setAndSync({ morningPlanTime: v })} placeholder="08:00" />
            </View>
            <View style={{ flex: 1 }}>
              <TimeField label={t('eveningReview')} value={s.eveningReviewTime} onChange={(v) => setAndSync({ eveningReviewTime: v })} placeholder="21:30" />
            </View>
          </Row>
        ) : null}
        <Toggle label={t('waterReminders')} value={s.waterReminders} onChange={(v) => setAndSync({ waterReminders: v })} />
        <Txt v="caption">{t('defaultReminder')}</Txt>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {[0, 5, 10, 15, 30, 60].map((m) => (
            <Chip key={m} small label={m === 0 ? t('atTime') : t('minBefore', { n: m })} active={s.defaultRemindBefore === m} onPress={() => setSettings({ defaultRemindBefore: m })} />
          ))}
        </Row>
        <Btn
          small
          kind="soft"
          icon="notifications-outline"
          title={t('testNotification')}
          onPress={async () => {
            const ok = await sendTest(s.lang);
            if (!ok) toast(t('notifDenied'));
          }}
        />
      </Glass>

      <VoiceCard />
      <SmartRemindersCard />

      {/* Targets */}
      <Glass style={{ gap: 4 }}>
        <Txt v="label">🎯 {t('targets')}</Txt>
        <Stepper label={t('waterGoal')} value={s.waterGoalMl} step={250} min={500} onChange={(v) => setSettings({ waterGoalMl: v })} />
        <Stepper label={t('glassSize')} value={s.glassMl} step={50} min={100} onChange={(v) => setSettings({ glassMl: v })} />
        <Stepper label={t('workoutsWeek')} value={s.workoutsPerWeek} min={1} max={14} onChange={(v) => setSettings({ workoutsPerWeek: v })} />
        <Stepper label={t('stepsGoal')} value={s.stepsGoal} step={500} min={1000} onChange={(v) => setSettings({ stepsGoal: v })} />
        <Stepper label={`${t('sleepRange')} min`} value={s.sleepGoal[0]} min={4} max={s.sleepGoal[1]} onChange={(v) => setSettings({ sleepGoal: [v, s.sleepGoal[1]] })} />
        <Stepper label={`${t('sleepRange')} max`} value={s.sleepGoal[1]} min={s.sleepGoal[0]} max={12} onChange={(v) => setSettings({ sleepGoal: [s.sleepGoal[0], v] })} />
        <Stepper label={t('focusLength')} value={s.pomodoro.focus} step={5} min={5} max={120} onChange={(v) => setSettings({ pomodoro: { ...s.pomodoro, focus: v } })} />
        <Stepper label={t('breakLength')} value={s.pomodoro.short} min={1} max={30} onChange={(v) => setSettings({ pomodoro: { ...s.pomodoro, short: v } })} />
      </Glass>

      {/* Privacy */}
      <Glass style={{ gap: 4 }}>
        <Txt v="label">🔒 {t('privacy')}</Txt>
        <Toggle
          label={t('biometric')}
          value={s.biometricLock}
          onChange={async (v) => {
            if (v && Platform.OS !== 'web') {
              const ok = (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
              if (!ok) return toast('Face ID / fingerprint is not set up on this device');
              const r = await LocalAuthentication.authenticateAsync({ promptMessage: t('unlockPrompt') });
              if (!r.success) return;
            }
            setSettings({ biometricLock: v });
          }}
        />
        <Toggle label={t('speakReplies')} value={s.speakReplies} onChange={(v) => setSettings({ speakReplies: v })} />
        <Toggle label={t('haptics')} value={s.haptics} onChange={(v) => setSettings({ haptics: v })} />
        <Toggle label={t('weekStartsMonday')} value={s.weekStartsMonday} onChange={(v) => setSettings({ weekStartsMonday: v })} />
      </Glass>

      {/* Data */}
      <Glass style={{ gap: 10 }}>
        <Txt v="label">💾 {t('data')}</Txt>
        <Txt v="caption">{t('dataDesc')}</Txt>
        <Btn kind="soft" icon="archive-outline" title={t('exportJson')} onPress={() => run(exportJSON)} />
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          <Btn small kind="soft" icon="grid-outline" title={t('exportCsv')} onPress={() => run(exportCSV)} style={{ flexGrow: 1, flexBasis: 140 }} />
          <Btn small kind="soft" icon="calendar-outline" title={t('exportIcs')} onPress={() => run(exportICS)} style={{ flexGrow: 1, flexBasis: 140 }} />
        </Row>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          <Btn small kind="soft" icon="document-text-outline" title={t('exportMd')} onPress={() => run(exportMarkdown)} style={{ flexGrow: 1, flexBasis: 140 }} />
          <Btn small kind="soft" icon="cash-outline" title={t('exportMoneyCsv')} onPress={() => run(exportMoneyCSV)} style={{ flexGrow: 1, flexBasis: 140 }} />
        </Row>
        <Btn
          small
          kind="ghost"
          icon="cloud-upload-outline"
          title={t('importJson')}
          onPress={() =>
            run(async () => {
              const d = await pickBackup();
              if (!d) return;
              confirm(t('importJson'), t('importConfirm'), () => {
                useData.getState().replaceAll(d);
                rescheduleAllTasks();
                toast(t('importDone'));
              });
            })
          }
        />
      </Glass>

      <Btn kind="ghost" icon="log-out-outline" title={t('signOut')} onPress={() => useAuth.getState().signOut()} />
      <Btn kind="danger" icon="trash-outline" title={t('deleteAll')} onPress={() => confirm(t('deleteAll'), t('deleteConfirm'), () => useAuth.getState().deleteAccount())} />
      <Txt v="caption" style={{ textAlign: 'center' }}>
        {t('appName')} · {t('version', { v: Constants.expoConfig?.version ?? '1.0.0' })}
      </Txt>
    </Screen>
  );
}

function Insights() {
  const t = useT();
  const c = useTheme();
  const tasks = useData((s) => s.data!.tasks);
  const days = useData((s) => s.data!.days);
  const stats = useMemo(() => {
    const today = todayKey();
    const keys = Array.from({ length: 7 }, (_, i) => addDaysKey(today, -i));
    const inRange = tasks.filter((x) => x.date && keys.includes(x.date));
    const done = inRange.filter((x) => x.done).length;
    const focus = keys.reduce((a, k) => a + (days[k]?.focusMin ?? 0), 0);
    const sleeps = keys.map((k) => sleepHours(days[k]?.sleepStart, days[k]?.sleepEnd)).filter((x): x is number => x != null);
    const moods = keys.map((k) => days[k]?.mood).filter((x): x is number => !!x);
    // best hour of day for completions
    const hours: Record<number, number> = {};
    tasks.filter((x) => x.doneAt).forEach((x) => {
      const h = new Date(x.doneAt!).getHours();
      hours[h] = (hours[h] ?? 0) + 1;
    });
    const best = Object.entries(hours).sort((a, b) => b[1] - a[1])[0]?.[0];
    return {
      done,
      rate: inRange.length ? Math.round((done / inRange.length) * 100) : 0,
      focus,
      sleep: sleeps.length ? (sleeps.reduce((a, b) => a + b, 0) / sleeps.length).toFixed(1) : '–',
      mood: moods.length ? (moods.reduce((a, b) => a + b, 0) / moods.length).toFixed(1) : '–',
      best: best != null ? `${best.padStart(2, '0')}:00` : '–',
    };
  }, [tasks, days]);
  const items: [string, string | number][] = [
    [t('tasksDone7'), stats.done],
    [t('completionRate'), `${stats.rate}%`],
    [t('focus7'), stats.focus],
    [t('avgSleep'), `${stats.sleep}h`],
    [t('avgMood'), `${stats.mood}/5`],
    ['⚡ Peak hour', stats.best],
  ];
  return (
    <Glass style={{ gap: 10 }}>
      <Txt v="label">📈 {t('insights')}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {items.map(([k, v]) => (
          <View key={k} style={{ flexBasis: 100, flexGrow: 1, minWidth: 0, backgroundColor: c.card, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: c.border }}>
            <Txt v="h2">{v}</Txt>
            <Txt v="caption" numberOfLines={2}>
              {k}
            </Txt>
          </View>
        ))}
      </View>
    </Glass>
  );
}

function AISettings() {
  const t = useT();
  const c = useTheme();
  const user = useAuth((s) => s.user)!;
  const ai = useData((s) => s.data!.settings.ai);
  const setSettings = useData((s) => s.setSettings);
  const [key, setKey] = useState('');
  const [hasKey, setHasKey] = useState(false);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState<'models' | 'test' | null>(null);
  const [status, setStatus] = useState('');

  // Reset the form when the provider changes (during render, not in an effect).
  const [seenProvider, setSeenProvider] = useState(ai.provider);
  if (seenProvider !== ai.provider) {
    setSeenProvider(ai.provider);
    setKey('');
    setModels([]);
    setStatus('');
  }
  useEffect(() => {
    let live = true;
    loadKey(user.id, ai.provider).then((k) => live && setHasKey(!!k));
    return () => {
      live = false;
    };
  }, [ai.provider, user.id]);

  const setProvider = (p: AIProvider) => setSettings({ ai: { provider: p, model: p === 'none' ? '' : DEFAULT_MODELS[p] } });

  const storeKey = async () => {
    if (!key.trim()) return;
    await saveKey(user.id, ai.provider, key.trim());
    setKey('');
    setHasKey(true);
    toast(t('keySaved'));
  };

  const currentKey = async () => (key.trim() ? key.trim() : await loadKey(user.id, ai.provider));

  const fetchModels = async () => {
    setBusy('models');
    try {
      const list = await listModels(ai.provider, await currentKey());
      setModels(list);
    } catch (e: any) {
      setStatus(`⚠️ ${e.message}`);
    } finally {
      setBusy(null);
    }
  };

  const test = async () => {
    setBusy('test');
    setStatus('');
    try {
      if (key.trim()) await storeKey();
      const reply = await chat({ provider: ai.provider, model: ai.model, apiKey: await loadKey(user.id, ai.provider) }, { system: 'Reply with one short friendly sentence.', messages: [{ role: 'user', text: 'Say hi to me in my planner app.' }], maxTokens: 200 });
      setStatus(`${t('connected')} · ${reply.slice(0, 120)}`);
    } catch (e: any) {
      setStatus(`⚠️ ${e.message}`);
    } finally {
      setBusy(null);
    }
  };

  const shown = models.filter((m) => !filter || m.id.toLowerCase().includes(filter.toLowerCase()) || m.label.toLowerCase().includes(filter.toLowerCase())).slice(0, 60);

  return (
    <Glass style={{ gap: 12 }}>
      <Txt v="label">✨ {t('ai')}</Txt>
      <Txt v="caption">{t('aiDesc')}</Txt>
      <Segmented
        value={ai.provider}
        onChange={setProvider}
        options={[
          { value: 'none', label: t('none') },
          { value: 'gemini', label: 'Gemini' },
          { value: 'openrouter', label: 'OpenRouter' },
        ]}
      />
      {ai.provider !== 'none' ? (
        <>
          <Field
            label={`${t('apiKey')}${hasKey ? ' · ✓' : ''}`}
            value={key}
            onChangeText={setKey}
            placeholder={hasKey ? '••••••••••••' : ai.provider === 'gemini' ? 'AIza…' : 'sk-or-…'}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            onSubmitEditing={storeKey}
            right={key ? <Pressable onPress={storeKey} hitSlop={8}><Icon name="checkmark-circle" size={22} color={c.accent} /></Pressable> : null}
          />
          <Row style={{ justifyContent: 'space-between' }}>
            <Pressable onPress={() => Linking.openURL(KEY_URLS[ai.provider as 'gemini'])}>
              <Txt v="caption" color={c.accent}>
                🔑 {t('getKey')} ↗
              </Txt>
            </Pressable>
            {hasKey ? (
              <Pressable onPress={async () => { await saveKey(user.id, ai.provider, ''); setHasKey(false); }}>
                <Txt v="caption" color={c.danger}>
                  {t('removeKey')}
                </Txt>
              </Pressable>
            ) : null}
          </Row>
          <Field label={t('model')} value={ai.model} onChangeText={(v) => setSettings({ ai: { ...ai, model: v.trim() } })} autoCapitalize="none" autoCorrect={false} />
          <Row>
            <Btn small kind="soft" icon="list-outline" title={t('loadModels')} loading={busy === 'models'} onPress={fetchModels} style={{ flex: 1 }} />
            <Btn small icon="flash-outline" title={t('testConnection')} loading={busy === 'test'} onPress={test} style={{ flex: 1 }} />
          </Row>
          {status ? <Txt v="caption">{status}</Txt> : null}
          {models.length ? (
            <View style={{ gap: 8 }}>
              <Field value={filter} onChangeText={setFilter} placeholder={`${t('search')} (${models.length})`} />
              <ScrollView style={{ maxHeight: 260 }} nestedScrollEnabled>
                {shown.map((m) => (
                  <Pressable key={m.id} onPress={() => { setSettings({ ai: { ...ai, model: m.id } }); setModels([]); }} style={{ paddingVertical: 8, borderBottomWidth: 1, borderColor: c.border }}>
                    <Txt>
                      {m.label} {m.free ? '🆓' : ''}
                    </Txt>
                    <Txt v="caption">{m.id}</Txt>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}
          {busy ? <ActivityIndicator color={c.accent} /> : null}
        </>
      ) : null}
    </Glass>
  );
}
