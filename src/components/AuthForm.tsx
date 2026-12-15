import { Link, router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LANGUAGES, useT } from '../i18n';
import { useAuth } from '../store/auth';
import { useTheme } from '../theme';
import { Backdrop, Btn, Chip, Field, Glass, Icon, Txt } from './ui';

export function Logo({ size = 56 }: { size?: number }) {
  const c = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 3, backgroundColor: c.cardStrong, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: size * 0.5 }}>🪐</Text>
    </View>
  );
}

export function AuthForm({ mode }: { mode: 'signin' | 'signup' }) {
  const t = useT();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const guestLang = useAuth((s) => s.guestLang);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const eyeBtn = (
    <Pressable onPress={() => setShow((v) => !v)} hitSlop={12} accessibilityRole="button" accessibilityLabel={show ? 'hide password' : 'show password'} style={{ padding: 6 }}>
      <Icon name={show ? 'eye-off-outline' : 'eye-outline'} size={20} color={c.sub} />
    </Pressable>
  );

  const submit = async () => {
    setErr('');
    if (!email.trim() || !pw || (mode === 'signup' && (!name.trim() || !pw2))) return setErr(t('errFillAll'));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setErr(t('errEmail'));
    if (mode === 'signup') {
      if (pw.length < 6) return setErr(t('errPassword'));
      if (pw !== pw2) return setErr(t('errMismatch'));
    }
    setBusy(true);
    const e = mode === 'signup' ? await useAuth.getState().signUp(name, email, pw) : await useAuth.getState().signIn(email, pw);
    setBusy(false);
    if (e) return setErr(t(e));
    if (mode === 'signup') setTimeout(() => router.replace('/onboarding'), 50);
  };

  return (
    <View style={{ flex: 1 }}>
      <Backdrop />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 22, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24, gap: 18, maxWidth: 480, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', gap: 10 }}>
            <Logo size={68} />
            <Txt v="hero">{t('appName')}</Txt>
            <Txt v="sub" style={{ textAlign: 'center' }}>
              {mode === 'signin' ? t('welcomeBack') : t('letsBegin')}
            </Txt>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, alignItems: 'center' }}>
            {LANGUAGES.map((l) => (
              <Chip key={l.code} small label={l.label} active={guestLang === l.code} onPress={() => useAuth.getState().setGuestLang(l.code)} />
            ))}
          </ScrollView>

          <Glass style={{ gap: 12 }} padding={18}>
            {mode === 'signup' ? <Field label={t('name')} value={name} onChangeText={setName} autoComplete="name" textContentType="name" /> : null}
            <Field label={t('email')} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
            <Field
              label={t('password')}
              value={pw}
              onChangeText={setPw}
              secureTextEntry={!show}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              textContentType={mode === 'signup' ? 'newPassword' : 'password'}
              right={eyeBtn}
              onSubmitEditing={mode === 'signin' ? submit : undefined}
            />
            {mode === 'signup' ? (
              <Field
                label={t('confirmPassword')}
                value={pw2}
                onChangeText={setPw2}
                secureTextEntry={!show}
                autoComplete="new-password"
                textContentType="newPassword"
                right={eyeBtn}
                onSubmitEditing={submit}
              />
            ) : null}
            {err ? <Txt color={c.danger}>{err}</Txt> : null}
            <Btn title={mode === 'signin' ? t('signIn') : t('signUp')} onPress={submit} loading={busy} />
          </Glass>

          <Link href={mode === 'signin' ? '/sign-up' : '/sign-in'} replace style={{ alignSelf: 'center' }}>
            <Txt color={c.accent} style={{ fontWeight: '600' }}>
              {mode === 'signin' ? t('noAccount') : t('haveAccount')}
            </Txt>
          </Link>
          <Txt v="caption" style={{ textAlign: 'center', paddingHorizontal: 12 }}>
            🔒 {t('localAccountNote')}
          </Txt>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
