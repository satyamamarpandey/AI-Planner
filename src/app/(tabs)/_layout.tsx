import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Tabs } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Logo } from '../../components/AuthForm';
import { JarvisButton, WakeWordListener } from '../../components/Jarvis';
import { Icon, type IconName, Txt } from '../../components/ui';
import { useT, type TKey } from '../../i18n';
import { haptic } from '../../lib/tasks';
import { useAuth } from '../../store/auth';
import { useData } from '../../store/data';
import { useTheme } from '../../theme';

interface TabDef {
  name: string;
  label: TKey;
  icon: IconName;
  iconOn: IconName;
}

const ALL: Record<string, TabDef> = {
  index: { name: 'index', label: 'today', icon: 'sunny-outline', iconOn: 'sunny' },
  week: { name: 'week', label: 'myWeek', icon: 'calendar-outline', iconOn: 'calendar' },
  reminders: { name: 'reminders', label: 'reminders', icon: 'notifications-outline', iconOn: 'notifications' },
  wellness: { name: 'wellness', label: 'wellness', icon: 'heart-outline', iconOn: 'heart' },
  life: { name: 'life', label: 'life', icon: 'apps-outline', iconOn: 'apps' },
  groceries: { name: 'groceries', label: 'groceries', icon: 'cart-outline', iconOn: 'cart' },
  selfcare: { name: 'selfcare', label: 'skinHair', icon: 'sparkles-outline', iconOn: 'sparkles' },
  notes: { name: 'notes', label: 'notebook', icon: 'document-text-outline', iconOn: 'document-text' },
  money: { name: 'money', label: 'money', icon: 'wallet-outline', iconOn: 'wallet' },
  rules: { name: 'rules', label: 'rules', icon: 'shield-checkmark-outline', iconOn: 'shield-checkmark' },
  goals: { name: 'goals', label: 'goals', icon: 'flag-outline', iconOn: 'flag' },
  coaches: { name: 'coaches', label: 'coaches', icon: 'chatbubbles-outline', iconOn: 'chatbubbles' },
  me: { name: 'me', label: 'me', icon: 'person-circle-outline', iconOn: 'person-circle' },
};

/** Bottom bar on phones */
const PHONE = ['index', 'week', 'reminders', 'life', 'me'];
/** Sidebar / top bar on tablets & desktop */
const WIDE_NAV = ['index', 'week', 'reminders', 'wellness', 'groceries', 'selfcare', 'notes', 'money', 'rules', 'goals', 'coaches', 'me'];
/** Screens reached from the Life hub on phones */
const LIFE_CHILDREN = ['wellness', 'groceries', 'selfcare', 'notes', 'money', 'rules', 'goals', 'coaches'];

type BarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

const WIDE = 900;

export default function TabsLayout() {
  const { width, height } = useWindowDimensions();
  const theme = useData((s) => s.data?.settings.theme);
  const wide = width >= WIDE;
  const top = wide && theme === 'pearl';
  const insets = useSafeAreaInsets();
  const kb = useKeyboardVisible();
  const compact = height < 500;
  // Phone: float above the bottom tab bar. Wide: bottom-right corner.
  const barH = compact ? 48 : 66;
  const fabBottom = wide || kb ? insets.bottom + 24 : Math.max(insets.bottom, 10) + barH + 12;
  return (
    <View style={{ flex: 1 }}>
      <Tabs
        tabBar={(p) => (!wide ? kb && Platform.OS !== 'web' ? null : <BottomBar {...p} compact={compact} /> : top ? <TopBar {...p} /> : <SideBar {...p} />)}
        screenOptions={{ headerShown: false, tabBarPosition: !wide ? 'bottom' : top ? 'top' : 'left', sceneStyle: { backgroundColor: 'transparent' } }}>
        {Object.keys(ALL).map((n) => (
          <Tabs.Screen key={n} name={n} />
        ))}
      </Tabs>
      <JarvisButton bottom={fabBottom} right={(wide ? 28 : 16) + insets.right} />
      <WakeWordListener />
    </View>
  );
}

function useKeyboardVisible() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setShown(true));
    const b = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setShown(false));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
  return shown;
}

function useNav(p: BarProps) {
  return (routeName: string) => {
    const route = p.state.routes.find((r) => r.name === routeName);
    if (!route) return;
    haptic();
    p.navigateToTab(route.key);
  };
}

function BottomBar({ compact, ...p }: BarProps & { compact?: boolean }) {
  const c = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const go = useNav(p);
  const current = p.state.routes[p.state.index]?.name;
  const active = LIFE_CHILDREN.includes(current) ? 'life' : current;
  const content = (
    <View style={{ flexDirection: 'row', paddingVertical: compact ? 4 : 8, paddingHorizontal: 6 }}>
      {PHONE.map((n) => {
        const tb = ALL[n];
        const on = active === n;
        return (
          <Pressable key={n} onPress={() => go(n)} style={{ flex: 1, minWidth: 0, alignItems: 'center', gap: 3, paddingVertical: 4, minHeight: 44, justifyContent: 'center' }} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t(tb.label)}>
            <View style={{ paddingHorizontal: width < 360 ? 10 : 16, paddingVertical: 5, borderRadius: 999, backgroundColor: on ? c.activeBg : 'transparent' }}>
              <Icon name={on ? tb.iconOn : tb.icon} size={21} color={on ? c.onActive : c.sub} />
            </View>
            {compact ? null : (
              <Text style={{ fontSize: 10.5, fontWeight: on ? '700' : '500', color: on ? c.text : c.sub }} numberOfLines={1} maxFontSizeMultiplier={1.3}>
                {t(tb.label)}
              </Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );
  return (
    // Full-width wrapper so the pill is truly centred (absolute + alignSelf alone drifts on some widths).
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: Math.max(insets.bottom, compact ? 6 : 10), alignItems: 'center', paddingLeft: insets.left + 12, paddingRight: insets.right + 12 }}>
      <View style={{ width: '100%', maxWidth: 640, borderRadius: 28, overflow: 'hidden', borderWidth: 1, borderColor: c.border }}>
        {Platform.OS === 'ios' ? (
          <BlurView intensity={40} tint={c.dark ? 'dark' : 'light'}>
            {content}
          </BlurView>
        ) : (
          <View style={{ backgroundColor: c.bar }}>{content}</View>
        )}
      </View>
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
    <View style={{ width: 220 + insets.left, padding: 14, paddingLeft: insets.left + 14, paddingTop: insets.top + 14, paddingBottom: insets.bottom + 14 }}>
      <View style={{ flex: 1, borderRadius: 28, borderWidth: 1, borderColor: c.border, overflow: 'hidden', padding: 14, gap: 4 }}>
        <LinearGradient colors={c.sidebar} style={StyleSheet.absoluteFill} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <Logo size={38} />
          <View>
            <Txt v="h3">{t('appName')}</Txt>
            <Txt v="caption">Planner</Txt>
          </View>
        </View>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 4 }}>
          {WIDE_NAV.map((n) => {
            const tb = ALL[n];
            const on = active === n;
            return (
              <Pressable
                key={n}
                onPress={() => go(n)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  borderRadius: 16,
                  backgroundColor: on ? c.activeBg : pressed ? c.card : 'transparent',
                })}>
                <Icon name={on ? tb.iconOn : tb.icon} size={18} color={on ? c.onActive : c.sub} />
                <Text style={{ color: on ? c.onActive : c.sub, fontWeight: on ? '700' : '500', fontSize: 14, flexShrink: 1 }} numberOfLines={1} maxFontSizeMultiplier={1.3}>
                  {t(tb.label)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
}

/** Pill navigation across the top (Pearl theme on wide screens). */
function TopBar(p: BarProps) {
  const c = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const go = useNav(p);
  const user = useAuth((s) => s.user);
  const active = p.state.routes[p.state.index]?.name;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 4, width: '100%', maxWidth: 1100, alignSelf: 'center' }}>
      <Pressable onPress={() => go('me')} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.cardStrong, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}>
        <Txt v="h3">{user?.name?.slice(0, 1).toUpperCase() ?? '🪐'}</Txt>
      </Pressable>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 2, padding: 4, borderRadius: 999, backgroundColor: c.card, borderWidth: 1, borderColor: c.border }} style={{ flexGrow: 0 }}>
        {WIDE_NAV.filter((n) => n !== 'me').map((n) => {
          const on = active === n;
          return (
            <Pressable key={n} onPress={() => go(n)} style={({ pressed }) => ({ paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999, backgroundColor: on ? c.activeBg : pressed ? c.cardStrong : 'transparent' })}>
              <Text style={{ color: on ? c.onActive : c.text, fontWeight: on ? '700' : '500', fontSize: 14 }}>{t(ALL[n].label)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
