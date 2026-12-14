import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Tabs } from 'expo-router';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Logo } from '../../components/AuthForm';
import { Icon, type IconName, Txt } from '../../components/ui';
import { useT, type TKey } from '../../i18n';
import { haptic } from '../../lib/tasks';
import { useTheme } from '../../theme';

const TABS: { name: string; label: TKey; icon: IconName; iconOn: IconName }[] = [
  { name: 'index', label: 'today', icon: 'sunny-outline', iconOn: 'sunny' },
  { name: 'week', label: 'myWeek', icon: 'calendar-outline', iconOn: 'calendar' },
  { name: 'notes', label: 'notes', icon: 'document-text-outline', iconOn: 'document-text' },
  { name: 'coaches', label: 'coaches', icon: 'chatbubbles-outline', iconOn: 'chatbubbles' },
  { name: 'goals', label: 'goals', icon: 'flag-outline', iconOn: 'flag' },
  { name: 'me', label: 'me', icon: 'person-circle-outline', iconOn: 'person-circle' },
];

type BarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

const WIDE = 900;

export default function TabsLayout() {
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  return (
    <Tabs
      tabBar={(p) => (wide ? <SideBar {...p} /> : <BottomBar {...p} />)}
      screenOptions={{ headerShown: false, tabBarPosition: wide ? 'left' : 'bottom', sceneStyle: { backgroundColor: 'transparent' } }}>
      {TABS.map((tb) => (
        <Tabs.Screen key={tb.name} name={tb.name} />
      ))}
    </Tabs>
  );
}

function useNav(p: BarProps) {
  return (routeName: string) => {
    const route = p.state.routes.find((r) => r.name === routeName);
    if (!route) return;
    haptic();
    p.navigateToTab(route.key);
  };
}

function BottomBar(p: BarProps) {
  const c = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const go = useNav(p);
  const active = p.state.routes[p.state.index]?.name;
  const content = (
    <View style={{ flexDirection: 'row', paddingVertical: 8, paddingHorizontal: 6 }}>
      {TABS.map((tb) => {
        const on = active === tb.name;
        return (
          <Pressable key={tb.name} onPress={() => go(tb.name)} style={{ flex: 1, alignItems: 'center', gap: 3, paddingVertical: 4 }} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t(tb.label)}>
            <View style={{ paddingHorizontal: 14, paddingVertical: 4, borderRadius: 999, backgroundColor: on ? c.accent + '33' : 'transparent' }}>
              <Icon name={on ? tb.iconOn : tb.icon} size={21} color={on ? c.accent : c.sub} />
            </View>
            <Text style={{ fontSize: 10.5, fontWeight: on ? '700' : '500', color: on ? c.text : c.sub }} numberOfLines={1}>
              {t(tb.label)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
  return (
    <View style={{ position: 'absolute', left: 12, right: 12, bottom: Math.max(insets.bottom, 10), borderRadius: 28, overflow: 'hidden', borderWidth: 1, borderColor: c.border, maxWidth: 640, alignSelf: 'center', width: '94%' }}>
      {Platform.OS === 'ios' ? (
        <BlurView intensity={40} tint={c.dark ? 'dark' : 'light'}>
          {content}
        </BlurView>
      ) : (
        <View style={{ backgroundColor: c.dark ? 'rgba(30,18,46,0.94)' : 'rgba(255,255,255,0.94)' }}>{content}</View>
      )}
    </View>
  );
}

function SideBar(p: BarProps) {
  const c = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const go = useNav(p);
  const active = p.state.routes[p.state.index]?.name;
  return (
    <View style={{ width: 220, padding: 14, paddingTop: insets.top + 14, paddingBottom: insets.bottom + 14 }}>
      <View style={{ flex: 1, borderRadius: 28, borderWidth: 1, borderColor: c.border, overflow: 'hidden', padding: 14, gap: 6 }}>
        <LinearGradient colors={c.dark ? ['rgba(255,255,255,0.07)', 'rgba(120,80,220,0.35)'] : ['rgba(255,255,255,0.8)', 'rgba(200,170,255,0.5)']} style={StyleSheet.absoluteFill} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18 }}>
          <Logo size={38} />
          <View>
            <Txt v="h3">{t('appName')}</Txt>
            <Txt v="caption">Planner</Txt>
          </View>
        </View>
        {TABS.map((tb) => {
          const on = active === tb.name;
          return (
            <Pressable
              key={tb.name}
              onPress={() => go(tb.name)}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                paddingHorizontal: 12,
                paddingVertical: 10,
                borderRadius: 16,
                backgroundColor: on ? c.cardStrong : pressed ? c.card : 'transparent',
                borderWidth: on ? 1 : 0,
                borderColor: c.border,
              })}>
              <Icon name={on ? tb.iconOn : tb.icon} size={18} color={on ? c.accent : c.sub} />
              <Text style={{ color: on ? c.text : c.sub, fontWeight: on ? '700' : '500', fontSize: 14 }}>{t(tb.label)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
