import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { radius, useTheme } from '../theme';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function Icon({ name, size = 20, color, style }: { name: IconName; size?: number; color?: string; style?: StyleProp<TextStyle> }) {
  const c = useTheme();
  return <Ionicons name={name} size={size} color={color ?? c.text} style={style} />;
}

/** Gradient background with soft radial glows, like light through frosted glass. */
export function Backdrop({ children }: { children?: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={c.bg} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <RadialGradient id="g1" cx="85%" cy="8%" r="55%">
            <Stop offset="0" stopColor={c.glow1} stopOpacity={1} />
            <Stop offset="1" stopColor={c.glow1} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="g2" cx="10%" cy="92%" r="60%">
            <Stop offset="0" stopColor={c.glow2} stopOpacity={1} />
            <Stop offset="1" stopColor={c.glow2} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#g1)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#g2)" />
      </Svg>
      {children}
    </View>
  );
}

export function Screen({
  children,
  scroll = true,
  padded = true,
  contentStyle,
  refreshControl,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  refreshControl?: React.ReactElement<any>;
}) {
  const insets = useSafeAreaInsets();
  const pad: ViewStyle = { paddingTop: insets.top + 12, paddingHorizontal: padded ? 16 : 0, paddingBottom: insets.bottom + 110 };
  return (
    <View style={{ flex: 1 }}>
      <Backdrop />
      {scroll ? (
        <ScrollView
          contentContainerStyle={[pad, { gap: 14, maxWidth: 1100, width: '100%', alignSelf: 'center' }, contentStyle]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={refreshControl}>
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, pad, contentStyle]}>{children}</View>
      )}
    </View>
  );
}

type TxtVariant = 'hero' | 'h1' | 'h2' | 'h3' | 'body' | 'sub' | 'caption' | 'label' | 'mono';
export function Txt({ v = 'body', color, style, ...p }: TextProps & { v?: TxtVariant; color?: string }) {
  const c = useTheme();
  const base: Record<TxtVariant, TextStyle> = {
    hero: { fontSize: 34, fontWeight: '800', letterSpacing: -0.8, color: c.text },
    h1: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5, color: c.text },
    h2: { fontSize: 19, fontWeight: '700', letterSpacing: -0.2, color: c.text },
    h3: { fontSize: 16, fontWeight: '700', color: c.text },
    body: { fontSize: 15, color: c.text, lineHeight: 21 },
    sub: { fontSize: 14, color: c.sub, lineHeight: 20 },
    caption: { fontSize: 12, color: c.sub },
    label: { fontSize: 11, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', color: c.sub },
    mono: { fontSize: 15, fontVariant: ['tabular-nums'], color: c.text, fontWeight: '600' },
  };
  return <Text {...p} style={[base[v], color ? { color } : null, style]} />;
}

export function Glass({
  children,
  style,
  onPress,
  strong,
  padding = 16,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  strong?: boolean;
  padding?: number;
}) {
  const c = useTheme();
  const body = (
    <View
      style={[
        {
          backgroundColor: strong ? c.cardStrong : c.card,
          borderColor: c.border,
          borderWidth: StyleSheet.hairlineWidth * 2,
          borderRadius: radius.lg,
          padding,
          overflow: 'hidden',
        },
        style,
      ]}>
      <LinearGradient
        colors={c.dark ? ['rgba(255,255,255,0.08)', 'rgba(255,255,255,0)'] : ['rgba(255,255,255,0.7)', 'rgba(255,255,255,0)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.6, y: 0.6 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      {children}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] })}>
      {body}
    </Pressable>
  );
}

export function Btn({
  title,
  onPress,
  kind = 'primary',
  icon,
  loading,
  disabled,
  style,
  small,
}: {
  title?: string;
  onPress?: () => void;
  kind?: 'primary' | 'ghost' | 'soft' | 'danger';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const c = useTheme();
  const h = small ? 36 : 48;
  const fg = kind === 'primary' ? '#1b0f2a' : kind === 'danger' ? c.danger : c.text;
  const inner = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: h, paddingHorizontal: small ? 14 : 20 }}>
      {loading ? <ActivityIndicator color={fg} size="small" /> : icon ? <Icon name={icon} size={small ? 16 : 18} color={fg} /> : null}
      {title ? (
        <Text style={{ color: fg, fontWeight: '700', fontSize: small ? 13 : 15 }} numberOfLines={1}>
          {title}
        </Text>
      ) : null}
    </View>
  );
  return (
    <Pressable
      disabled={disabled || loading}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [{ opacity: disabled ? 0.45 : pressed ? 0.8 : 1, borderRadius: radius.pill, overflow: 'hidden' }, style]}>
      {kind === 'primary' ? (
        <LinearGradient colors={['#e9dcff', '#f7c2de']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
          {inner}
        </LinearGradient>
      ) : (
        <View
          style={{
            backgroundColor: kind === 'soft' ? c.cardStrong : 'transparent',
            borderColor: kind === 'danger' ? c.danger : c.border,
            borderWidth: 1,
            borderRadius: radius.pill,
          }}>
          {inner}
        </View>
      )}
    </Pressable>
  );
}

export function IconBtn({ name, onPress, size = 20, color, active, label, style }: { name: IconName; onPress?: () => void; size?: number; color?: string; active?: boolean; label?: string; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label ?? String(name)}
      style={({ pressed }) => [
        {
          width: size + 18,
          height: size + 18,
          borderRadius: 999,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: active ? c.accent : c.cardStrong,
          borderWidth: 1,
          borderColor: c.border,
          opacity: pressed ? 0.7 : 1,
        },
        style,
      ]}>
      <Icon name={name} size={size} color={active ? '#1b0f2a' : color ?? c.text} />
    </Pressable>
  );
}

export function Chip({ label, active, onPress, icon, color, small }: { label: string; active?: boolean; onPress?: () => void; icon?: IconName | string; color?: string; small?: boolean }) {
  const c = useTheme();
  const isEmoji = icon && !/^[a-z-]+$/.test(icon);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: small ? 10 : 12,
        height: small ? 28 : 34,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: active ? color ?? c.accent : c.border,
        backgroundColor: active ? (color ?? c.accent) + '33' : c.card,
        opacity: pressed ? 0.75 : 1,
      })}>
      {icon ? isEmoji ? <Text style={{ fontSize: small ? 12 : 14 }}>{icon}</Text> : <Icon name={icon as IconName} size={small ? 13 : 15} color={active ? color ?? c.accent : c.sub} /> : null}
      <Text style={{ color: active ? c.text : c.sub, fontSize: small ? 12 : 13, fontWeight: '600' }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Field({ label, right, style, ...p }: TextInputProps & { label?: string; right?: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ gap: 6 }}>
      {label ? <Txt v="caption">{label}</Txt> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.inputBg, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, paddingHorizontal: 14 }}>
        <TextInput
          placeholderTextColor={c.faint}
          style={[{ flex: 1, color: c.text, fontSize: 15, minHeight: 46, paddingVertical: 10 }, style]}
          {...p}
        />
        {right}
      </View>
    </View>
  );
}

export function Row({ children, style, gap = 10 }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Progress({ value, color, height = 6, track }: { value: number; color?: string; height?: number; track?: string }) {
  const c = useTheme();
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: Math.max(0, Math.min(1, value)), duration: 450, useNativeDriver: false }).start();
  }, [value, anim]);
  return (
    <View style={{ height, borderRadius: height, backgroundColor: track ?? c.track, overflow: 'hidden' }}>
      <Animated.View style={{ height, borderRadius: height, backgroundColor: color ?? c.accent, width: anim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
    </View>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: c.card, borderRadius: 999, padding: 3, borderWidth: 1, borderColor: c.border }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} style={{ flex: 1, paddingVertical: 8, borderRadius: 999, backgroundColor: on ? c.cardStrong : 'transparent', alignItems: 'center' }}>
            <Text style={{ color: on ? c.text : c.sub, fontWeight: on ? '700' : '500', fontSize: 13 }} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Toggle({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const c = useTheme();
  return (
    <Row style={{ justifyContent: 'space-between', paddingVertical: 6 }}>
      <View style={{ flex: 1 }}>
        <Txt>{label}</Txt>
        {hint ? <Txt v="caption">{hint}</Txt> : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: c.accent, false: c.cardStrong }} thumbColor={Platform.OS === 'android' ? '#fff' : undefined} />
    </Row>
  );
}

export function Stepper({ label, value, onChange, step = 1, min = 0, max = 100000, suffix }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; suffix?: string }) {
  return (
    <Row style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
      <Txt style={{ flex: 1 }}>{label}</Txt>
      <Row gap={8}>
        <IconBtn name="remove" size={16} onPress={() => onChange(Math.max(min, value - step))} label="decrease" />
        <Txt v="mono" style={{ minWidth: 56, textAlign: 'center' }}>
          {value}
          {suffix ?? ''}
        </Txt>
        <IconBtn name="add" size={16} onPress={() => onChange(Math.min(max, value + step))} label="increase" />
      </Row>
    </Row>
  );
}

/** Bottom sheet modal (center dialog on wide screens). */
export function Sheet({ visible, onClose, children, title, right }: { visible: boolean; onClose: () => void; children: React.ReactNode; title?: string; right?: React.ReactNode }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable style={{ flex: 1, backgroundColor: c.overlay }} onPress={onClose} />
        <View
          style={{
            maxHeight: '92%',
            backgroundColor: c.dark ? '#1f1230' : '#fbf7ff',
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            borderWidth: 1,
            borderColor: c.border,
            paddingBottom: insets.bottom + 12,
            width: '100%',
            maxWidth: 720,
            alignSelf: 'center',
          }}>
          <View style={{ alignItems: 'center', paddingTop: 8 }}>
            <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: c.border }} />
          </View>
          {title ? (
            <Row style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 4, justifyContent: 'space-between' }}>
              <Txt v="h2" style={{ flex: 1 }}>
                {title}
              </Txt>
              {right}
              <IconBtn name="close" size={18} onPress={onClose} label="close" />
            </Row>
          ) : null}
          <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function Empty({ emoji, text }: { emoji: string; text: string }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 18, gap: 6 }}>
      <Text style={{ fontSize: 30 }}>{emoji}</Text>
      <Txt v="sub" style={{ textAlign: 'center', maxWidth: 300 }}>
        {text}
      </Txt>
    </View>
  );
}

export function SectionHeader({ title, right, icon }: { title: string; right?: React.ReactNode; icon?: string }) {
  return (
    <Row style={{ justifyContent: 'space-between', marginTop: 4 }}>
      <Row gap={6}>
        {icon ? <Text style={{ fontSize: 15 }}>{icon}</Text> : null}
        <Txt v="label">{title}</Txt>
      </Row>
      {right}
    </Row>
  );
}

/** Small pill badge like "AI sleep coach" */
export function Badge({ label, emoji, onPress }: { label: string; emoji?: string; onPress?: () => void }) {
  const c = useTheme();
  return (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: c.cardStrong, borderWidth: 1, borderColor: c.border }}>
      {emoji ? <Text style={{ fontSize: 11 }}>{emoji}</Text> : null}
      <Text style={{ color: c.text, fontSize: 11, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

