import * as Notifications from 'expo-notifications';
import { useEffect, useState } from 'react';
import { AppState, Platform, Pressable, Switch, Text, View } from 'react-native';
import { SmartRemindersCard, SpokenRemindersCard, TimeField } from '../../components/settingsCards';
import { Btn, Chip, Empty, Field, Glass, Icon, IconBtn, Row, Screen, Segmented, Sheet, Txt } from '../../components/ui';
import { useT, type TKey } from '../../i18n';
import { addDaysKey, formatDate, todayKey } from '../../lib/date';
import { addReminder, deleteReminder, updateReminder } from '../../lib/lifeOps';
import { ensurePermission, sendTest, syncSystemNotifications } from '../../lib/notifications';
import { ALL_DAYS, EVERY_OPTIONS, intervalLabel, nextReminderAt, presetReminder, reminderTimes, WEEKDAYS_ONLY } from '../../lib/reminders';
import type { Reminder, ReminderKind, Settings } from '../../lib/types';
import { useData } from '../../store/data';
import { toast } from '../../store/ui';
import { useTheme } from '../../theme';

const QUICK: ReminderKind[] = ['water', 'stretch', 'eyes', 'medicine', 'walk', 'winddown'];
const EMOJIS = ['💧', '🧘', '👀', '💊', '🚶', '🌙', '🔔', '📞', '🍎', '☀️', '📚', '🙏', '🏋️', '🧴'];
const EMPTY: Reminder[] = [];

function useNotifPermission() {
  const [granted, setGranted] = useState(true);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const check = () => Notifications.getPermissionsAsync().then((p) => setGranted(p.granted)).catch(() => {});
    check();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => sub.remove();
  }, []);
  return [granted, setGranted] as const;
}

export default function Reminders() {
  const t = useT();
  const c = useTheme();
  const list = useData((s) => s.data?.reminders ?? EMPTY);
  const [editing, setEditing] = useState<Reminder | null>(null);
  const [granted, setGranted] = useNotifPermission();
  const name = (r: Reminder) => r.title || t(`rk_${r.kind}` as TKey);
  const quick = QUICK.filter((k) => !list.some((r) => r.kind === k));

  const addPreset = async (kind: ReminderKind) => {
    const r = addReminder(presetReminder(kind));
    toast(t('reminderAdded', { t: `${r.emoji} ${name(r)} · ${describe(r)}` }));
    if (await ensurePermission()) setGranted(true);
  };

  const describe = (r: Reminder) => {
    const when =
      r.mode === 'every'
        ? `${t('everyN', { n: intervalLabel(r.everyMin, t('hoursShort'), t('minutesShort')) })} · ${r.from}–${r.until}`
        : reminderTimes(r).join(', ');
    return `${when} · ${daysLabel(r.days, t)}`;
  };

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Txt v="h1">{t('reminders')}</Txt>
          <Txt v="caption">{t('remindersSub')}</Txt>
        </View>
        <Btn small icon="add" title={t('newReminder')} onPress={() => setEditing(presetReminder('custom'))} />
      </Row>

      {!granted ? (
        <Glass style={{ gap: 8, borderColor: c.warn + '88' }}>
          <Txt>🔕 {t('notifOff')}</Txt>
          <Btn small icon="notifications" title={t('turnOn')} onPress={async () => setGranted(await ensurePermission())} />
        </Glass>
      ) : null}

      {quick.length ? (
        <View style={{ gap: 8 }}>
          <Txt v="label">{t('quickStart')}</Txt>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            {quick.map((k) => (
              <Chip key={k} icon={presetReminder(k).emoji} label={t(`rk_${k}` as TKey)} onPress={() => addPreset(k)} />
            ))}
          </Row>
        </View>
      ) : null}

      <Glass style={{ gap: 2 }} padding={8}>
        {list.length === 0 ? <Empty emoji="🔔" text={t('noReminders')} /> : null}
        {list.map((r, i) => {
          const next = nextReminderAt(r);
          return (
            <Pressable
              key={r.id}
              onPress={() => setEditing(r)}
              accessibilityRole="button"
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 16, backgroundColor: pressed ? c.cardStrong : 'transparent', borderTopWidth: i ? 1 : 0, borderColor: c.border })}>
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.cardStrong, alignItems: 'center', justifyContent: 'center', opacity: r.enabled ? 1 : 0.5 }}>
                <Text style={{ fontSize: 22 }}>{r.emoji}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt v="h3" numberOfLines={1} style={{ opacity: r.enabled ? 1 : 0.6 }}>
                  {name(r)}
                </Txt>
                <Txt v="caption" numberOfLines={2}>
                  {describe(r)}
                </Txt>
                {next ? (
                  <Txt v="caption" color={c.accent}>
                    {t('nextAt', { t: nextLabel(next, t) })}
                  </Txt>
                ) : null}
              </View>
              <Switch
                value={r.enabled}
                onValueChange={async (v) => {
                  updateReminder(r.id, { enabled: v });
                  if (v && (await ensurePermission())) setGranted(true);
                }}
                trackColor={{ true: c.accent, false: c.cardStrong }}
                thumbColor={Platform.OS === 'android' ? '#fff' : undefined}
                accessibilityLabel={name(r)}
              />
            </Pressable>
          );
        })}
      </Glass>

      <CheckinsCard />
      <SpokenRemindersCard />
      <SmartRemindersCard />
      <TaskDefaultsCard />

      {editing ? <ReminderSheet r={editing} isNew={!list.some((x) => x.id === editing.id)} onClose={() => setEditing(null)} /> : null}
    </Screen>
  );
}

function nextLabel(d: Date, t: ReturnType<typeof useT>) {
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (key === todayKey()) return time;
  if (key === addDaysKey(todayKey(), 1)) return `${t('tomorrow')} ${time}`;
  return `${formatDate(key, t.language.intl, { weekday: 'short' })} ${time}`;
}

function daysLabel(days: number[], t: ReturnType<typeof useT>) {
  const set = [...days].sort().join();
  if (set === ALL_DAYS.join()) return t('everyDay');
  if (set === WEEKDAYS_ONLY.join()) return t('weekdays');
  if (set === '0,6') return t('weekendsLabel');
  const sunday = addDaysKey(todayKey(), -new Date().getDay());
  return [...days]
    .sort()
    .map((d) => formatDate(addDaysKey(sunday, d), t.language.intl, { weekday: 'short' }))
    .join(', ');
}

function ReminderSheet({ r, isNew, onClose }: { r: Reminder; isNew: boolean; onClose: () => void }) {
  const t = useT();
  const c = useTheme();
  const [f, setF] = useState<Reminder>(r);
  const set = (p: Partial<Reminder>) => setF((x) => ({ ...x, ...p }));
  const times = reminderTimes(f);
  const sunday = addDaysKey(todayKey(), -new Date().getDay());
  const placeholder = t(`rk_${f.kind}` as TKey);

  const save = async () => {
    const clean: Reminder = { ...f, title: f.title.trim(), times: f.mode === 'times' && !f.times.length ? ['09:00'] : f.times };
    if (isNew) addReminder(clean);
    else updateReminder(clean.id, clean);
    onClose();
    if (await ensurePermission()) syncSystemNotifications();
  };

  return (
    <Sheet visible onClose={onClose} title={isNew ? t('newReminder') : t('editReminder')}>
      <Field label={t('reminderName')} value={f.title} onChangeText={(v) => set({ title: v })} placeholder={placeholder} autoFocus={isNew && f.kind === 'custom'} />

      <Txt v="caption">{t('icon')}</Txt>
      <Row gap={6} style={{ flexWrap: 'wrap' }}>
        {EMOJIS.map((e) => (
          <Pressable
            key={e}
            onPress={() => set({ emoji: e })}
            accessibilityRole="button"
            accessibilityState={{ selected: f.emoji === e }}
            style={{ width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: f.emoji === e ? c.accent + '44' : c.card, borderWidth: 1, borderColor: f.emoji === e ? c.accent : c.border }}>
            <Text style={{ fontSize: 20 }}>{e}</Text>
          </Pressable>
        ))}
      </Row>

      <Segmented<Reminder['mode']>
        value={f.mode}
        onChange={(m) => set({ mode: m })}
        options={[
          { value: 'every', label: t('repeatEvery') },
          { value: 'times', label: t('atSetTimes') },
        ]}
      />

      {f.mode === 'every' ? (
        <>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            {EVERY_OPTIONS.map((m) => (
              <Chip key={m} label={intervalLabel(m, t('hoursShort'), t('minutesShort'))} active={f.everyMin === m} onPress={() => set({ everyMin: m })} />
            ))}
          </Row>
          <TimeField label={t('fromTime')} value={f.from} onChange={(v) => set({ from: v })} />
          <TimeField label={t('untilTime')} value={f.until} onChange={(v) => set({ until: v })} />
          <Txt v="caption">{t('reminderEveryHint')}</Txt>
        </>
      ) : (
        <View style={{ gap: 8 }}>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            {f.times.map((tm, i) => (
              <Row key={`${tm}-${i}`} gap={4}>
                <TimeField compact value={tm} onChange={(v) => set({ times: f.times.map((x, j) => (j === i ? v : x)) })} />
                {f.times.length > 1 ? <IconBtn name="close" size={14} onPress={() => set({ times: f.times.filter((_, j) => j !== i) })} label={t('delete')} /> : null}
              </Row>
            ))}
          </Row>
          <Btn
            small
            kind="ghost"
            icon="add"
            title={t('addTime')}
            onPress={() => {
              const last = f.times[f.times.length - 1] ?? '08:00';
              const h = (Number(last.slice(0, 2)) + 3) % 24;
              set({ times: [...f.times, `${String(h).padStart(2, '0')}:${last.slice(3, 5)}`] });
            }}
            style={{ alignSelf: 'flex-start' }}
          />
        </View>
      )}

      <Row gap={6} style={{ justifyContent: 'space-between' }}>
        {ALL_DAYS.map((d) => {
          const on = f.days.includes(d);
          return (
            <Pressable
              key={d}
              onPress={() => set({ days: on ? f.days.filter((x) => x !== d) : [...f.days, d].sort() })}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={{ flex: 1, maxWidth: 46, aspectRatio: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.activeBg : c.card, borderWidth: 1, borderColor: on ? c.activeBg : c.border }}>
              <Text style={{ color: on ? c.onActive : c.sub, fontWeight: '700', fontSize: 13 }} maxFontSizeMultiplier={1.2}>
                {formatDate(addDaysKey(sunday, d), t.language.intl, { weekday: 'narrow' })}
              </Text>
            </Pressable>
          );
        })}
      </Row>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        <Chip small label={t('everyDay')} active={f.days.length === 7} onPress={() => set({ days: ALL_DAYS })} />
        <Chip small label={t('weekdays')} active={f.days.join() === WEEKDAYS_ONLY.join()} onPress={() => set({ days: WEEKDAYS_ONLY })} />
        <Chip small label={t('weekendsLabel')} active={f.days.join() === '0,6'} onPress={() => set({ days: [0, 6] })} />
      </Row>

      <Glass strong padding={12}>
        <Row>
          <Icon name="notifications-outline" size={18} color={c.accent} />
          <Txt style={{ flex: 1 }}>
            {t('timesPerDay', { n: times.length })} · {times.slice(0, 8).join(', ')}
            {times.length > 8 ? '…' : ''}
          </Txt>
        </Row>
      </Glass>

      <Btn title={t('save')} icon="checkmark" onPress={save} disabled={!f.days.length || (f.mode === 'every' && !times.length)} />
      {!isNew ? (
        <Btn
          kind="danger"
          icon="trash-outline"
          title={t('delete')}
          onPress={() => {
            deleteReminder(r.id);
            onClose();
          }}
        />
      ) : null}
    </Sheet>
  );
}

function CheckinsCard() {
  const t = useT();
  const s = useData((st) => st.data!.settings);
  const setAndSync = (patch: Partial<Settings>) => {
    useData.getState().setSettings(patch);
    ensurePermission().then(() => syncSystemNotifications());
  };
  return (
    <Glass style={{ gap: 6 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt v="label" style={{ flex: 1 }}>☀️ {t('dailyCheckins')}</Txt>
        <Switch value={s.dailyNudges} onValueChange={(v) => setAndSync({ dailyNudges: v })} />
      </Row>
      {s.dailyNudges ? (
        <>
          <TimeField label={t('morningPlan')} value={s.morningPlanTime} onChange={(v) => setAndSync({ morningPlanTime: v })} placeholder="08:00" />
          <TimeField label={t('eveningReview')} value={s.eveningReviewTime} onChange={(v) => setAndSync({ eveningReviewTime: v })} placeholder="21:30" />
        </>
      ) : null}
    </Glass>
  );
}

function TaskDefaultsCard() {
  const t = useT();
  const s = useData((st) => st.data!.settings);
  return (
    <Glass style={{ gap: 8 }}>
      <Txt v="label">✅ {t('taskReminders')}</Txt>
      <Txt v="caption">{t('defaultReminder')}</Txt>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {[0, 5, 10, 15, 30, 60].map((m) => (
          <Chip key={m} small label={m === 0 ? t('atTime') : t('minBefore', { n: m })} active={s.defaultRemindBefore === m} onPress={() => useData.getState().setSettings({ defaultRemindBefore: m })} />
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
  );
}
