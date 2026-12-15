import { useWindowDimensions, View } from 'react-native';
import { PageHeader } from '../../components/PageHeader';
import { Screen } from '../../components/ui';
import { HabitOfWeekCard, MindCard, MoveCard, SleepCard, SugarCard, SupplementsCard, WaterCard } from '../../components/wellness';
import { useT } from '../../i18n';

/** Sleep, water, movement, mood and habits — moved off Today to keep it focused on the plan. */
export default function Wellness() {
  const t = useT();
  const { width } = useWindowDimensions();
  const wide = width >= 700;
  return (
    <Screen>
      <PageHeader title={t('wellness')} sub={t('wellnessSub')} />
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 14, flexWrap: 'wrap' }}>
        {[WaterCard, SleepCard, MoveCard, MindCard, HabitOfWeekCard, SupplementsCard, SugarCard].map((Card, i) => (
          <View key={i} style={wide ? { flexBasis: width >= 1100 ? '31%' : '48%', flexGrow: 1 } : undefined}>
            <Card />
          </View>
        ))}
      </View>
    </Screen>
  );
}
