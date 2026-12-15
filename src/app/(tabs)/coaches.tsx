import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import { PageHeader } from '../../components/PageHeader';
import { Btn, Glass, Icon, Row, Screen, Txt } from '../../components/ui';
import { useT } from '../../i18n';
import { COACHES, hasAI } from '../../lib/assistant';
import { useData } from '../../store/data';
import { useTheme } from '../../theme';

export default function Coaches() {
  const t = useT();
  const c = useTheme();
  const { width } = useWindowDimensions();
  const chats = useData((s) => s.data!.chats);
  const provider = useData((s) => s.data!.settings.ai.provider);
  const [ready, setReady] = useState(true);
  useEffect(() => {
    hasAI().then(setReady);
  }, [provider]);
  const cols = width >= 900 ? 3 : 2;

  return (
    <Screen>
      <PageHeader title={t('coaches')} sub={t('coachesSub')} />
      {!ready ? (
        <Glass style={{ gap: 10 }}>
          <Row>
            <Icon name="key-outline" size={20} color={c.accent} />
            <Txt style={{ flex: 1 }}>{t('aiNotSet')}</Txt>
          </Row>
          <Btn small title={t('setupAI')} icon="sparkles" onPress={() => router.push('/me')} />
        </Glass>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {COACHES.map((co) => {
          const last = chats[co.id]?.[chats[co.id].length - 1];
          return (
            <View key={co.id} style={{ width: cols === 2 ? '48%' : '31.8%', flexGrow: 1 }}>
              <Glass onPress={() => (co.id === 'stars' ? router.push('/stars') : router.push({ pathname: '/coach/[id]', params: { id: co.id } }))} style={{ gap: 10, minHeight: 150 }}>
                <LinearGradient colors={co.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 50, height: 50, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontSize: 26 }}>{co.emoji}</Text>
                </LinearGradient>
                <Txt v="h3">{t(co.name)}</Txt>
                <Txt v="caption" numberOfLines={2}>
                  {last ? last.text : t(co.desc)}
                </Txt>
              </Glass>
            </View>
          );
        })}
      </View>
    </Screen>
  );
}
