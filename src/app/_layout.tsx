import * as LocalAuthentication from 'expo-local-authentication';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TaskEditor, ToastHost } from '../components/tasks';
import { Backdrop, Btn, Txt } from '../components/ui';
import { useT } from '../i18n';
import { refreshCategory, setupNotifications, snooze, syncSystemNotifications } from '../lib/notifications';
import { toggleTask } from '../lib/tasks';
import { useAuth } from '../store/auth';
import { useData } from '../store/data';
import { useTheme } from '../theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const ready = useAuth((s) => s.ready);
  const user = useAuth((s) => s.user);
  const locked = useAuth((s) => s.locked);
  const c = useTheme();
  const lang = useData((s) => s.data?.settings.lang);

  useEffect(() => {
    useAuth.getState().init().finally(() => SplashScreen.hideAsync().catch(() => {}));
  }, []);

  // Notification actions: "Mark done" / "Snooze" buttons and taps.
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    setupNotifications((action, data) => {
      if (action === 'done' && data?.taskId) {
        const task = useData.getState().data?.tasks.find((t) => t.id === data.taskId);
        if (task && !task.done) toggleTask(task.id);
      } else if (action === 'snooze') {
        snooze(data.title ?? '', data.body ?? '', { taskId: data.taskId });
      } else if (action === 'open') {
        if (data?.route) router.push(data.route);
      }
    }).then((c) => (cleanup = c));
    return () => cleanup?.();
  }, []);

  // Keep recurring rituals scheduled in the user's language.
  useEffect(() => {
    if (!user || !lang) return;
    refreshCategory(lang);
    const d = useData.getState().data!;
    syncSystemNotifications(d.settings, d.habits, d.systemNotifIds).then((ids) => useData.getState().setSystemNotifIds(ids));
  }, [user?.id, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-lock when the app goes to the background.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background' && useData.getState().data?.settings.biometricLock) useAuth.setState({ locked: true });
    });
    return () => sub.remove();
  }, []);

  if (!ready) return <View style={{ flex: 1, backgroundColor: c.bg[0] }} />;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style={c.dark ? 'light' : 'dark'} />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg[0] }, animation: 'fade' }}>
          <Stack.Protected guard={!user}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
          <Stack.Protected guard={!!user}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="onboarding" options={{ animation: 'slide_from_bottom' }} />
            <Stack.Screen name="focus" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
            <Stack.Screen name="review" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
            <Stack.Screen name="stars" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="coach/[id]" options={{ animation: 'slide_from_right' }} />
          </Stack.Protected>
        </Stack>
        {user ? <TaskEditor /> : null}
        <ToastHost />
        {user && locked ? <LockScreen /> : null}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function LockScreen() {
  const t = useT();
  const unlock = async () => {
    if (Platform.OS === 'web') return useAuth.getState().unlock();
    const has = (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
    if (!has) return useAuth.getState().unlock();
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: t('unlockPrompt') });
    if (r.success) useAuth.getState().unlock();
  };
  useEffect(() => {
    unlock();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
      <Backdrop />
      <Txt style={{ fontSize: 56 }}>🔒</Txt>
      <Txt v="h1">{t('appName')}</Txt>
      <Btn title={t('unlock')} icon="finger-print" onPress={unlock} />
    </View>
  );
}
