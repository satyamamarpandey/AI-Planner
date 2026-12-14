import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Btn, Field, Glass, IconBtn, Row, Screen, Txt } from '../components/ui';
import { useT } from '../i18n';
import { askCoach, hasAI, PROMPTS } from '../lib/assistant';
import { useData } from '../store/data';
import { toast } from '../store/ui';
import { useTheme } from '../theme';

const SIGNS: [string, string, number, number][] = [
  // name, emoji, start month, start day
  ['Capricorn', '♑', 12, 22],
  ['Aquarius', '♒', 1, 20],
  ['Pisces', '♓', 2, 19],
  ['Aries', '♈', 3, 21],
  ['Taurus', '♉', 4, 20],
  ['Gemini', '♊', 5, 21],
  ['Cancer', '♋', 6, 21],
  ['Leo', '♌', 7, 23],
  ['Virgo', '♍', 8, 23],
  ['Libra', '♎', 9, 23],
  ['Scorpio', '♏', 10, 23],
  ['Sagittarius', '♐', 11, 22],
];

/** Accepts DD.MM.YYYY, DD/MM/YYYY or YYYY-MM-DD */
function parseBirth(s: string): { m: number; d: number } | null {
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s.trim());
  if (m) return { m: Number(m[2]), d: Number(m[3]) };
  m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/.exec(s.trim());
  if (m) return { m: Number(m[2]), d: Number(m[1]) };
  return null;
}

export function sunSign(date: string): [string, string] | null {
  const p = parseBirth(date);
  if (!p || p.m < 1 || p.m > 12 || p.d < 1 || p.d > 31) return null;
  let sign = SIGNS[0];
  for (const s of SIGNS) {
    if (p.m > s[2] || (p.m === s[2] && p.d >= s[3])) sign = s;
  }
  if (p.m === 12 && p.d >= 22) sign = SIGNS[0];
  if (p.m === 1 && p.d < 20) sign = SIGNS[0];
  return [sign[0], sign[1]];
}

export default function Stars() {
  const t = useT();
  const c = useTheme();
  const birth = useData((s) => s.data!.settings.birth);
  const setSettings = useData((s) => s.setSettings);
  const [date, setDate] = useState(birth?.date ?? '');
  const [time, setTime] = useState(birth?.time ?? '');
  const [city, setCity] = useState(birth?.city ?? '');
  const [reading, setReading] = useState('');
  const [busy, setBusy] = useState(false);
  const sign = sunSign(birth?.date ?? '');

  const show = async () => {
    const s = sunSign(date);
    if (!s) return toast('DD.MM.YYYY');
    setSettings({ birth: { date, time, city } });
    if (!(await hasAI())) return;
    setBusy(true);
    try {
      const r = await askCoach('stars', [{ role: 'user', text: PROMPTS.horoscope(s[0]) }]);
      setReading(r.reply);
    } catch (e: any) {
      toast(e?.message ?? t('error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen tabBar={false}>
      <Row>
        <IconBtn name="chevron-back" size={18} onPress={() => router.back()} />
      </Row>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Txt v="hero" style={{ textAlign: 'center' }}>
          {t('starsTitle')}
        </Txt>
        <Txt v="sub" style={{ textAlign: 'center' }}>
          {t('starsSub')}
        </Txt>
      </View>
      <Glass style={{ gap: 12 }}>
        <Field label={t('birthDate')} value={date} onChangeText={setDate} placeholder="09.05.2000" keyboardType="numbers-and-punctuation" />
        <Field label={t('birthTime')} value={time} onChangeText={setTime} placeholder="14:32" />
        <Field label={t('city')} value={city} onChangeText={setCity} placeholder="Barcelona" />
      </Glass>
      <Btn title={t('showSign')} onPress={show} loading={busy} />
      {sign ? (
        <Glass strong style={{ alignItems: 'center', gap: 8 }}>
          <Text style={{ fontSize: 64, color: c.accent }}>{sign[1]}</Text>
          <Txt v="h2">{t('yourSign', { s: sign[0] })}</Txt>
          {reading ? (
            <>
              <Txt v="label">{t('todayReading')}</Txt>
              <Txt style={{ textAlign: 'center' }}>{reading}</Txt>
            </>
          ) : null}
        </Glass>
      ) : null}
    </Screen>
  );
}
