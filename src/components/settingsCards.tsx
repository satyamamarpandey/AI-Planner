import { useEffect, useState } from 'react';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform, Pressable, Text, View } from 'react-native';
import { getLanguage, useT } from '../i18n';
import { formatDate, addDaysKey, todayKey } from '../lib/date';
import { ensurePermission, exactAlarmsGranted, requestExactAlarms, syncSystemNotifications } from '../lib/notifications';
import type { SmartReminders, VoiceReminderMode, VoiceSettings } from '../lib/types';
import { speak, voiceSupported } from '../lib/voice';
import { useData } from '../store/data';
import { openJarvis } from '../store/ui';
import { useTheme } from '../theme';
import { Btn, Chip, Field, Glass, Icon, Row, Segmented, Stepper, Toggle, Txt } from './ui';

const toDate = (hhmm: string) => {
  const [h, m] = (/^\d{1,2}:\d{2}$/.test(hhmm) ? hhmm : '09:00').split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
};
const fromDate = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/**
 * Time setting. Phones get the native clock picker (tap → pick), the web keeps a typed HH:MM field.
 * Pass `compact` to render just the tappable time (for use inside rows / chips).
 */
export function TimeField({ label, value, onChange, placeholder, compact }: { label?: string; value: string; onChange: (v: string) => void; placeholder?: string; compact?: boolean }) {
  const c = useTheme();
  if (Platform.OS === 'web') return <TypedTime label={label} value={value} onChange={onChange} placeholder={placeholder} />;
  const pill =
    Platform.OS === 'ios' ? (
      <DateTimePicker mode="time" display="compact" value={toDate(value)} onChange={(e, d) => e.type === 'set' && d && onChange(fromDate(d))} accentColor={c.accent} themeVariant={c.dark ? 'dark' : 'light'} />
    ) : (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label ?? ''} ${value}`}
        hitSlop={6}
        onPress={() =>
          DateTimePickerAndroid.open({
            value: toDate(value),
            mode: 'time',
            is24Hour: true,
            onChange: (e, d) => {
              if (e.type === 'set' && d) onChange(fromDate(d));
            },
          })
        }
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, minHeight: 40, borderRadius: 999, backgroundColor: c.inputBg, borderWidth: 1, borderColor: c.border, opacity: pressed ? 0.7 : 1, alignSelf: 'flex-start' })}>
        <Icon name="time-outline" size={16} color={c.sub} />
        <Text style={{ color: c.text, fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] }} maxFontSizeMultiplier={1.4}>
          {value || placeholder || '--:--'}
        </Text>
      </Pressable>
    );
  if (compact || !label) return pill;
  return (
    <Row style={{ justifyContent: 'space-between', minHeight: 44 }}>
      <Txt style={{ flex: 1 }}>{label}</Txt>
      {pill}
    </Row>
  );
}

/** Web fallback: HH:MM input that keeps what the user types and only saves valid times. */
function TypedTime({ label, value, onChange, placeholder }: { label?: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  const [v, setV] = useState(value);
  // Follow outside changes (reset, import) without an effect.
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setV(value);
  }
  const commit = (x: string) => {
    const m = /^(\d{1,2})[:.]?(\d{2})$/.exec(x.trim());
    if (!m) return;
    const h = Number(m[1]);
    const mi = Number(m[2]);
    if (h > 23 || mi > 59) return;
    const s = `${String(h).padStart(2, '0')}:${m[2]}`;
    if (s !== value) onChange(s);
  };
  const input = (
    <Field
      style={label ? { width: 96, textAlign: 'center' } : undefined}
      value={v}
      onChangeText={(x) => {
        setV(x);
        if (/^\d{1,2}:\d{2}$/.test(x)) commit(x);
      }}
      onBlur={() => commit(v)}
      placeholder={placeholder ?? '08:00'}
      maxLength={5}
    />
  );
  if (!label) return input;
  return (
    <Row style={{ justifyContent: 'space-between', minHeight: 44 }}>
      <Txt style={{ flex: 1 }}>{label}</Txt>
      {input}
    </Row>
  );
}

const setAndSync = (patch: Parameters<ReturnType<typeof useData.getState>['setSettings']>[0]) => {
  useData.getState().setSettings(patch);
  ensurePermission().then(() => syncSystemNotifications());
};

export function VoiceCard() {
  const t = useT();
  const v = useData((s) => s.data!.settings.voice);
  const set = (patch: Partial<VoiceSettings>, sync = false) => {
    const next = { ...useData.getState().data!.settings.voice, ...patch };
    if (sync) setAndSync({ voice: next });
    else useData.getState().setSettings({ voice: next });
  };
  const [name, setName] = useState(v.assistantName);
  return (
    <Glass style={{ gap: 10 }}>
      <Txt v="label">🎙️ {t('voiceAssistant')}</Txt>
      {!voiceSupported() ? <Txt v="caption">{t('jvVoiceUnavailable')}</Txt> : null}
      <Row>
        <View style={{ flex: 1 }}>
          <Field label={t('assistantName')} value={name} onChangeText={setName} onBlur={() => name.trim() && set({ assistantName: name.trim().slice(0, 20) })} maxLength={20} />
        </View>
        <Btn small kind="soft" icon="mic" title={t('jvTalk', { name: v.assistantName })} onPress={() => openJarvis({ kind: 'listen' })} style={{ marginTop: 18 }} />
      </Row>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {['Lumi', 'Jarvis', 'Friday', 'Nova', 'Sakhi', 'Luna'].map((n) => (
          <Chip
            key={n}
            small
            label={n}
            active={v.assistantName === n}
            onPress={() => {
              setName(n);
              set({ assistantName: n });
            }}
          />
        ))}
      </Row>
      <Toggle label={t('jvHandsFree')} hint={t('handsFreeHint')} value={v.handsFree} onChange={(x) => set({ handsFree: x })} />
      <Toggle label={t('wakeWord')} hint={t('wakeWordHint', { name: v.assistantName })} value={v.wakeWord} onChange={(x) => set({ wakeWord: x })} />
      <Stepper label={t('voiceSpeed')} value={Math.round(v.rate * 10)} onChange={(x) => set({ rate: x / 10 })} min={5} max={20} step={1} suffix="×0.1" />

      <Toggle label={t('dailyBriefing')} hint={t('briefingHint', { name: v.assistantName })} value={v.briefing} onChange={(x) => set({ briefing: x }, true)} />
      {v.briefing ? <TimeField label={t('dailyBriefing')} value={v.briefingTime} onChange={(x) => set({ briefingTime: x }, true)} placeholder="07:45" /> : null}
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        <Btn
          small
          kind="ghost"
          icon="volume-high"
          title={t('testVoice')}
          onPress={() => {
            const lang = useData.getState().data!.settings.lang;
            speak(t('jvGreeting', { g: t('goodMorning'), name: v.assistantName }), getSpeech(lang), v.rate);
          }}
        />
        <Btn small kind="ghost" icon="sparkles" title={t('jvSugBrief')} onPress={() => openJarvis({ kind: 'briefing' })} />
      </Row>
    </Glass>
  );
}

/** Spoken reminders: off / always / only within a time window. */
export function SpokenRemindersCard() {
  const t = useT();
  const v = useData((s) => s.data!.settings.voice);
  const set = (patch: Partial<VoiceSettings>) => useData.getState().setSettings({ voice: { ...useData.getState().data!.settings.voice, ...patch } });
  return (
    <Glass style={{ gap: 8 }}>
      <Txt v="label">🔊 {t('voiceReminders')}</Txt>
      <Segmented<VoiceReminderMode>
        value={v.reminders}
        onChange={(x) => set({ reminders: x })}
        options={[
          { value: 'off', label: t('vrOff') },
          { value: 'always', label: t('vrAlways') },
          { value: 'scheduled', label: t('vrScheduled') },
        ]}
      />
      {v.reminders === 'scheduled' ? (
        <>
          <TimeField label={t('speakFrom')} value={v.windowFrom} onChange={(x) => set({ windowFrom: x })} />
          <TimeField label={t('speakUntil')} value={v.windowTo} onChange={(x) => set({ windowTo: x })} placeholder="21:30" />
        </>
      ) : null}
      <Txt v="caption">{t('vrHint')}</Txt>
    </Glass>
  );
}

const getSpeech = (lang: string) => getLanguage(lang).speech;

export function SmartRemindersCard() {
  const t = useT();
  const s = useData((st) => st.data!.settings.smart);
  const [exact, setExact] = useState(true);
  useEffect(() => {
    exactAlarmsGranted().then(setExact);
  }, []);
  const set = (patch: Partial<SmartReminders>) => setAndSync({ smart: { ...useData.getState().data!.settings.smart, ...patch } });
  // Localized short weekday names, Sunday first (JS weekday order).
  const sunday = addDaysKey(todayKey(), -new Date().getDay());
  const lang = t.language.intl;
  return (
    <Glass style={{ gap: 8 }}>
      <Txt v="label">🧠 {t('smartReminders')}</Txt>
      <Toggle label={t('remindBills')} value={s.bills} onChange={(x) => set({ bills: x })} />
      {s.bills ? <TimeField label={t('remindBills')} value={s.billTime} onChange={(x) => set({ billTime: x })} placeholder="09:00" /> : null}
      <Toggle label={t('remindSkinAM')} value={s.skinAM} onChange={(x) => set({ skinAM: x })} />
      {s.skinAM ? <TimeField label={t('remindSkinAM')} value={s.skinAMTime} onChange={(x) => set({ skinAMTime: x })} placeholder="07:30" /> : null}
      <Toggle label={t('remindSkinPM')} value={s.skinPM} onChange={(x) => set({ skinPM: x })} />
      {s.skinPM ? <TimeField label={t('remindSkinPM')} value={s.skinPMTime} onChange={(x) => set({ skinPMTime: x })} placeholder="21:45" /> : null}
      <Toggle label={t('remindGroceries')} value={s.groceries} onChange={(x) => set({ groceries: x })} />
      {s.groceries ? (
        <>
          <Txt v="caption">{t('shoppingDay')}</Txt>
          <Row gap={6} style={{ flexWrap: 'wrap' }}>
            {[0, 1, 2, 3, 4, 5, 6].map((d) => (
              <Chip key={d} small label={formatDate(addDaysKey(sunday, d), lang, { weekday: 'short' })} active={s.shoppingDay === d} onPress={() => set({ shoppingDay: d })} />
            ))}
          </Row>
          <TimeField label={t('shoppingDay')} value={s.shoppingTime} onChange={(x) => set({ shoppingTime: x })} placeholder="10:00" />
        </>
      ) : null}
      <Toggle label={t('remindRules')} value={s.rules} onChange={(x) => set({ rules: x })} />
      {s.rules ? <TimeField label={t('remindRules')} value={s.rulesTime} onChange={(x) => set({ rulesTime: x })} placeholder="20:30" /> : null}
      <Toggle label={t('remindProducts')} value={s.products} onChange={(x) => set({ products: x })} />
      {!exact ? (
        <View style={{ gap: 6, marginTop: 4 }}>
          <Txt v="caption">
            ⏰ {t('exactAlarms')}: {t('exactAlarmsHint')}
          </Txt>
          <Btn small kind="soft" icon="alarm-outline" title={t('allow')} onPress={() => requestExactAlarms().then(setExact)} />
        </View>
      ) : null}
    </Glass>
  );
}
