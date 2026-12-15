import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useT, type TKey } from '../i18n';
import { todayKey } from '../lib/date';
import { nextReminderAt } from '../lib/reminders';
import type { Reminder } from '../lib/types';
import { fmtMoney, monthKey, summarizeMonth } from '../lib/life';
import { EMPTY_LIST, useData } from '../store/data';
import { radius, useTheme } from '../theme';
import { Txt } from './ui';

/** "At a glance" on Today: water, next reminder, groceries to buy, money left. */
export function LifeGlance() {
  const t = useT();
  const c = useTheme();
  const date = new Date();
  const key = monthKey(date);
  const water = useData((s) => s.data!.days[todayKey()]?.water ?? 0);
  const waterGoal = useData((s) => s.data!.settings.waterGoalMl);
  const reminders = useData((s) => s.data!.reminders ?? EMPTY_LIST) as readonly Reminder[];
  const groceries = useData((s) => s.data!.groceries);
  const money = useData((s) => s.data!.money);
  const cur = useData((s) => s.data!.settings.currency) || '$';
  const next = reminders
    .map((r) => ({ r, at: nextReminderAt(r, date) }))
    .filter((x) => x.at)
    .sort((a, b) => a.at!.getTime() - b.at!.getTime())[0];
  const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const toBuy = groceries.filter((g) => !g.done).length;
  const sum = summarizeMonth(money, key);
  const tiles = [
    { emoji: '💧', title: t('wellness'), value: `${water} / ${waterGoal} ml`, href: '/wellness' },
    next
      ? { emoji: next.r.emoji, title: next.r.title || t(`rk_${next.r.kind}` as TKey), value: hhmm(next.at!), href: '/reminders' }
      : { emoji: '🔔', title: t('reminders'), value: t('newReminder'), href: '/reminders' },
    { emoji: '🛒', title: t('groceries'), value: t('itemsToBuy', { n: toBuy }), href: '/groceries' },
    ...(sum.income > 0 || money.bills.length
      ? [{ emoji: '💰', title: t('left'), value: fmtMoney(sum.left, cur, t.language.intl), href: '/money', bad: sum.left < 0 }]
      : [{ emoji: '💰', title: t('money'), value: t('addIncome'), href: '/money' }]),
  ] as { emoji: string; title: string; value: string; href: string; bad?: boolean }[];
  return (
    <View style={{ gap: 8 }}>
      <Txt v="caption">{t('atAGlance')}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {tiles.map((x) => (
          <Pressable
            key={x.href}
            onPress={() => router.navigate(x.href as any)}
            accessibilityRole="button"
            style={({ pressed }) => ({ flexGrow: 1, flexBasis: '40%', minWidth: 0, padding: 12, borderRadius: radius.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, opacity: pressed ? 0.75 : 1, gap: 2 })}
          >
            <Text style={{ fontSize: 18 }}>{x.emoji}</Text>
            <Txt v="caption" numberOfLines={1}>
              {x.title}
            </Txt>
            <Text numberOfLines={1} style={{ color: x.bad ? c.danger : c.text, fontWeight: '800', fontSize: 15 }}>
              {x.value}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
