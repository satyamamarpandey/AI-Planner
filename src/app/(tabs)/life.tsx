import { router } from 'expo-router';
import { Text, useWindowDimensions, View } from 'react-native';
import { PageHeader } from '../../components/PageHeader';
import { Glass, Screen, Txt } from '../../components/ui';
import { useT, type TKey } from '../../i18n';
import { todayKey } from '../../lib/date';
import { fmtMoney, monthKey, summarizeMonth } from '../../lib/life';
import { useData } from '../../store/data';
import { useTheme } from '../../theme';

/** Hub for the life modules on phones (wide screens reach them from the sidebar / top bar). */
export default function Life() {
  const t = useT();
  const c = useTheme();
  const { width } = useWindowDimensions();
  const d = useData((s) => s.data!);
  const today = todayKey();
  const routine = d.selfcare.days[new Date().getDay()];
  const steps = routine.morning.length + routine.night.length + routine.hair.length;
  const ticked = (d.selfcare.log[today] ?? []).length;
  const toBuy = d.groceries.filter((g) => !g.done).length;
  const sum = summarizeMonth(d.money, monthKey());
  const kept = (d.rulesLog[today] ?? []).length;
  const activeGoals = d.goals.filter((g) => !g.archived).length;

  const tiles: { route: string; emoji: string; title: TKey; stat: string }[] = [
    { route: '/wellness', emoji: '💧', title: 'wellness', stat: `${d.days[today]?.water ?? 0} / ${d.settings.waterGoalMl} ml` },
    { route: '/coaches', emoji: '💬', title: 'coaches', stat: t('coachesSub') },
    { route: '/groceries', emoji: '🛒', title: 'groceries', stat: t('itemsToBuy', { n: toBuy }) },
    { route: '/selfcare', emoji: '🧴', title: 'skinHair', stat: `${routine.label} · ${ticked}/${steps}` },
    { route: '/money', emoji: '💸', title: 'money', stat: `${t('left')}: ${fmtMoney(sum.left, d.settings.currency, t.language.intl)}` },
    { route: '/notes', emoji: '📓', title: 'notebook', stat: `${d.notes.length}` },
    { route: '/rules', emoji: '🛡️', title: 'rules', stat: t('keptCount', { a: kept, b: d.rules.length }) },
    { route: '/goals', emoji: '🎯', title: 'goals', stat: `${activeGoals} · ${d.habits.length} ${t('habits').toLowerCase()}` },
    { route: '/focus', emoji: '⏱️', title: 'focusTitle', stat: t('minutesFocused', { n: d.days[today]?.focusMin ?? 0 }) },
    { route: '/review', emoji: '🌙', title: 'reviewTitle', stat: d.days[today]?.reviewed ? '✓' : '—' },
    { route: '/stars', emoji: '✨', title: 'starsTitle', stat: d.settings.birth ? '★' : '—' },
  ];
  const cols = width >= 700 ? 3 : 2;

  return (
    <Screen>
      <PageHeader title={t('life')} sub={t('lifeSub')} back={false} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {tiles.map((x) => (
          <View key={x.route} style={{ width: cols === 2 ? '48%' : '31.5%', flexGrow: 1 }}>
            <Glass onPress={() => router.push(x.route as any)} style={{ gap: 8, minHeight: 128 }}>
              <View style={{ width: 46, height: 46, borderRadius: 16, backgroundColor: c.cardStrong, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.border }}>
                <Text style={{ fontSize: 24 }}>{x.emoji}</Text>
              </View>
              <Txt v="h3">{t(x.title)}</Txt>
              <Txt v="caption" numberOfLines={1}>
                {x.stat}
              </Txt>
            </Glass>
          </View>
        ))}
      </View>
    </Screen>
  );
}
