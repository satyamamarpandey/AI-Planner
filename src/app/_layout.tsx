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
import { getLanguage, useT } from '../i18n';
import { JarvisOverlay } from '../components/Jarvis';
import {
  consumeLaunchResponse,
  refreshCategory,
  requestSync,
  rescheduleAllTasks,
  setupNotifications,
  spokenReminder,
  syncSystemNotifications,
  voiceAllowedNow,
  type NotifAction,
} from '../lib/notifications';
import { speak } from '../lib/voice';
import { openJarvis, toast } from '../store/ui';
import { logGlass } from '../lib/lifeOps';
import type * as Notifications from 'expo-notifications';
import { snoozeTask, toggleTask } from '../lib/tasks';
import { useAuth } from '../store/auth';
import { useData } from '../store/data';
import { useTheme } from '../theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

// Notification responses can arrive before the account's data is loaded; hold them until it is.
let notifReady = false;
const pending: { action: NotifAction; data: any; content: { title: string; body: string } }[] = [];

function sayReminder(title: string, body: string) {
  const d = useData.getState().data;
  if (!d || !voiceAllowedNow(d.settings.voice)) return;
  const lang = getLanguage(d.settings.lang).speech;
  speak(spokenReminder(d.settings.lang, title, body), lang, d.settings.voice.rate);
}

function onNotifAction(action: NotifAction, data: any, content: { title: string; body: string }) {
  if (!notifReady || !useData.getState().data) {
    pending.push({ action, data, content });
    return;
  }
  if (action === 'done' && data?.reminderId) {
    if (data.rkind === 'water') {
      const ml = logGlass();
      toast(`💧 +${ml} ml`);
    }
    return;
  }
  if (action === 'done' && data?.taskId) {
    const task = useData.getState().data?.tasks.find((t) => t.id === data.taskId);
    if (task && !task.done) toggleTask(task.id);
    return;
  }
  if (action === 'snooze') {
    snoozeTask(data?.taskId, content.title, content.body);
    return;
  }
  if (data?.jarvis === 'briefing') {
    openJarvis({ kind: 'briefing' });
    return;
  }
  if (data?.taskId || data?.kind === 'test') sayReminder(content.title, content.body);
  if (data?.route) router.push(data.route);
}

/** A reminder arrived while the app is open: read it aloud if spoken reminders allow it now. */
function onNotifReceived(n: Notifications.Notification) {
  const c = n.request.content;
  const data: any = c.data ?? {};
  const d = useData.getState().data;
  if (!d) return;
  if (data.jarvis === 'briefing') {
    if (voiceAllowedNow(d.settings.voice)) openJarvis({ kind: 'briefing' });
    return;
  }
  sayReminder(c.title ?? '', c.body ?? '');
}

export default function RootLayout() {
  const ready = useAuth((s) => s.ready);
  const user = useAuth((s) => s.user);
  const locked = useAuth((s) => s.locked);
  const c = useTheme();
  const lang = useData((s) => s.data?.settings.lang);

  useEffect(() => {
    useAuth.getState().init().finally(() => SplashScreen.hideAsync().catch(() => {}));
  }, []);

  // Notification taps and action buttons (including the tap that launched the app).
  useEffect(() => setupNotifications(onNotifAction, onNotifReceived), []);
  const hasData = useData((s) => !!s.data);
  useEffect(() => {
    if (!ready || !user || !hasData) return;
    notifReady = true;
    consumeLaunchResponse(onNotifAction);
    const queued = pending.splice(0);
    queued.forEach((q) => onNotifAction(q.action, q.data, q.content));
  }, [ready, user?.id, hasData]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep recurring + smart reminders scheduled in the user's language, and in step with their data.
  useEffect(() => {
    if (!user || !lang) return;
    refreshCategory(lang);
    syncSystemNotifications();
    // Top up task reminders once per launch (iOS only keeps the 64 soonest).
    const id = setTimeout(() => rescheduleAllTasks(), 4000);
    const unsub = useData.subscribe((s, prev) => {
      const a = s.data;
      const b = prev.data;
      if (!a || !b || a === b) return;
      if (
        a.settings !== b.settings ||
        a.habits !== b.habits ||
        a.money.bills !== b.money.bills ||
        a.groceries !== b.groceries ||
        a.selfcare.days !== b.selfcare.days ||
        a.selfcare.products !== b.selfcare.products ||
        a.rules !== b.rules ||
        a.reminders !== b.reminders
      )
        requestSync();
    });
    return () => {
      clearTimeout(id);
      unsub();
    };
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
        {user ? <JarvisOverlay /> : null}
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
    // Only prompt when the app is on screen; a prompt started in the background is cancelled by the OS.
    if (AppState.currentState === 'active') unlock();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && unlock());
    return () => sub.remove();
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
