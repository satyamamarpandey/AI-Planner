import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useT } from '../i18n';
import { fmtMoney, monthKey, summarizeMonth } from '../lib/life';
import { EMPTY_LIST, useData } from '../store/data';
import { radius, useTheme } from '../theme';
import { Txt } from './ui';

/** "At a glance" row on Today: skin & hair progress, groceries to buy, money left. */
export function LifeGlance() {
  const t = useT();
  const c = useTheme();
  const date = new Date();
  const key = monthKey(date);
  const dayIdx = date.getDay();
  const routine = useData((s) => s.data!.selfcare.days[dayIdx]);
  const todayLog = useData((s) => s.data!.selfcare.log[`${key}-${String(date.getDate()).padStart(2, '0')}`] ?? EMPTY_LIST) as readonly string[];
  const groceries = useData((s) => s.data!.groceries);
  const money = useData((s) => s.data!.money);
  const cur = useData((s) => s.data!.settings.currency) || '$';
  const steps = [...routine.morning, ...routine.night, ...routine.hair];
  const doneSteps = steps.filter((x) => todayLog.includes(x.id)).length;
  const toBuy = groceries.filter((g) => !g.done).length;
  const sum = summarizeMonth(money, key);
  const tiles = [
    { emoji: '🧴', title: t('skinHair'), value: `${doneSteps}/${steps.length} ✓`, href: '/selfcare' },
    { emoji: '🛒', title: t('groceries'), value: t('itemsToBuy', { n: toBuy }), href: '/groceries' },
    ...(sum.income > 0 || money.bills.length
      ? [{ emoji: '💰', title: t('left'), value: fmtMoney(sum.left, cur, t.language.intl), href: '/money', bad: sum.left < 0 }]
      : [{ emoji: '💰', title: t('money'), value: t('addIncome'), href: '/money' }]),
  ] as { emoji: string; title: string; value: string; href: string; bad?: boolean }[];
  return (
    <View style={{ gap: 8 }}>
      <Txt v="caption">{t('atAGlance')}</Txt>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {tiles.map((x) => (
          <Pressable
            key={x.href}
            onPress={() => router.navigate(x.href as any)}
            style={({ pressed }) => ({ flex: 1, padding: 12, borderRadius: radius.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, opacity: pressed ? 0.75 : 1, gap: 2 })}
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
