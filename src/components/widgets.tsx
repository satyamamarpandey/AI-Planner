import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient as SvgGrad, Path, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../theme';
import { Icon, Txt } from './ui';

// ---------- Dot-matrix digits (5x7) ----------
const GLYPHS: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ':': ['0', '0', '1', '0', '1', '0', '0'],
  '.': ['0', '0', '0', '0', '0', '0', '1'],
  ' ': ['0', '0', '0', '0', '0', '0', '0'],
  '-': ['000', '000', '000', '111', '000', '000', '000'],
};

export function DotDigits({ value, dot = 5, color }: { value: string; dot?: number; color?: string }) {
  const c = useTheme();
  const col = color ?? c.gold;
  const gap = Math.max(1, Math.round(dot * 0.35));
  return (
    <View style={{ flexDirection: 'row', gap: dot + gap }} accessibilityLabel={value}>
      {value.split('').map((ch, i) => {
        const g = GLYPHS[ch] ?? GLYPHS[' '];
        return (
          <View key={i} style={{ gap }}>
            {g.map((row, r) => (
              <View key={r} style={{ flexDirection: 'row', gap }}>
                {row.split('').map((b, k) => (
                  <View
                    key={k}
                    style={{
                      width: dot,
                      height: dot,
                      borderRadius: dot,
                      backgroundColor: b === '1' ? col : 'transparent',
                      shadowColor: col,
                      shadowOpacity: b === '1' ? 0.8 : 0,
                      shadowRadius: dot,
                    }}
                  />
                ))}
              </View>
            ))}
          </View>
        );
      })}
    </View>
  );
}

// ---------- Sleep gauge (semi-circle with tick marks) ----------
export function SleepGauge({ hours, goal, labels }: { hours: number | null; goal: [number, number]; labels: { poor: string; fair: string; good: string; great: string } }) {
  const c = useTheme();
  const W = 240;
  const H = 140;
  const cx = W / 2;
  const cy = H - 12;
  const R = 100;
  const max = 12;
  const v = Math.max(0, Math.min(max, hours ?? 0));
  const ticks = 48;
  const angleFor = (h: number) => Math.PI + (h / max) * Math.PI;
  const filled = Math.round((v / max) * ticks);
  const knobA = angleFor(v);
  return (
    <View style={{ alignItems: 'center' }}>
      <Svg width={W} height={H}>
        <Defs>
          <SvgGrad id="gz" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={c.accent2} />
            <Stop offset="1" stopColor={c.accent} />
          </SvgGrad>
        </Defs>
        {Array.from({ length: ticks + 1 }, (_, i) => {
          const a = Math.PI + (i / ticks) * Math.PI;
          const inner = R - (i % 4 === 0 ? 16 : 11);
          const on = i <= filled && v > 0;
          return (
            <Line
              key={i}
              x1={cx + Math.cos(a) * inner}
              y1={cy + Math.sin(a) * inner}
              x2={cx + Math.cos(a) * R}
              y2={cy + Math.sin(a) * R}
              stroke={on ? 'url(#gz)' : c.faint}
              strokeWidth={on ? 3 : 2}
              strokeLinecap="round"
              opacity={on ? 1 : 0.55}
            />
          );
        })}
        {/* goal band */}
        <Path
          d={arc(cx, cy, R + 8, angleFor(goal[0]), angleFor(goal[1]))}
          stroke={c.good}
          strokeWidth={3}
          strokeLinecap="round"
          fill="none"
          opacity={0.7}
        />
        {v > 0 ? (
          <G>
            <Circle cx={cx + Math.cos(knobA) * (R - 6)} cy={cy + Math.sin(knobA) * (R - 6)} r={9} fill={c.dark ? '#fff' : c.accent} opacity={0.95} />
            <Circle cx={cx + Math.cos(knobA) * (R - 6)} cy={cy + Math.sin(knobA) * (R - 6)} r={4} fill={c.accent2} />
          </G>
        ) : null}
      </Svg>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: H }} pointerEvents="none">
        <Txt v="caption" style={{ position: 'absolute', left: 6, bottom: 4 }}>{labels.poor}</Txt>
        <Txt v="caption" style={{ position: 'absolute', left: 34, top: 26 }}>{labels.fair}</Txt>
        <Txt v="caption" style={{ position: 'absolute', right: 34, top: 26 }}>{labels.good}</Txt>
        <Txt v="caption" style={{ position: 'absolute', right: 2, bottom: 4 }}>{labels.great}</Txt>
      </View>
      <View style={{ position: 'absolute', top: H - 62, alignItems: 'center', flexDirection: 'row', gap: 4 }}>
        <DotDigits value={hours == null ? '-:--' : fmtHM(hours)} dot={4} />
        <Txt v="caption" style={{ marginTop: 18 }}>h</Txt>
      </View>
    </View>
  );
}

const fmtHM = (h: number) => {
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  return `${hh}:${String(mm === 60 ? 59 : mm).padStart(2, '0')}`;
};

function arc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const x0 = cx + Math.cos(a0) * r;
  const y0 = cy + Math.sin(a0) * r;
  const x1 = cx + Math.cos(a1) * r;
  const y1 = cy + Math.sin(a1) * r;
  return `M ${x0} ${y0} A ${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1} ${y1}`;
}

// ---------- Water glass ----------
export function WaterGlass({ fill, size = 110 }: { fill: number; size?: number }) {
  const c = useTheme();
  const anim = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.spring(anim, { toValue: Math.max(0, Math.min(1, fill)), useNativeDriver: false, friction: 7 }).start();
  }, [fill, anim]);
  const w = size * 0.78;
  const h = size;
  return (
    <View style={{ width: w, height: h, alignItems: 'center' }}>
      <View
        style={{
          width: w,
          height: h,
          borderBottomLeftRadius: 14,
          borderBottomRightRadius: 14,
          borderTopLeftRadius: 4,
          borderTopRightRadius: 4,
          borderWidth: 2,
          borderColor: c.dark ? 'rgba(255,255,255,0.35)' : 'rgba(60,40,100,0.25)',
          backgroundColor: c.dark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.5)',
          overflow: 'hidden',
          justifyContent: 'flex-end',
        }}>
        <Animated.View style={{ height: anim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '92%'] }), overflow: 'hidden' }}>
          <LinearGradient colors={['#a9dcff', c.water, '#4d9be8']} style={{ flex: 1 }} />
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 5, backgroundColor: 'rgba(255,255,255,0.55)' }} />
        </Animated.View>
        <View style={{ position: 'absolute', left: 8, top: 8, bottom: 10, width: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.25)' }} />
      </View>
    </View>
  );
}

// ---------- Progress ring ----------
export function Ring({ value, size = 64, stroke = 7, color, children, track }: { value: number; size?: number; stroke?: number; color?: string; children?: React.ReactNode; track?: string }) {
  const c = useTheme();
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Defs>
          <SvgGrad id="rg" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={color ?? c.accent} />
            <Stop offset="1" stopColor={color ? color : c.accent2} />
          </SvgGrad>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track ?? c.track} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="url(#rg)"
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${circ} ${circ}`}
          strokeDashoffset={circ * (1 - v)}
          strokeLinecap="round"
          rotation={-90}
          origin={`${size / 2}, ${size / 2}`}
        />
      </Svg>
      {children}
    </View>
  );
}

// ---------- Heatmap (mood / energy / habit grid) ----------
export function Heatmap({ values, columns, cell = 14, gap = 4, palette }: { values: (number | null)[]; columns: number; cell?: number; gap?: number; palette?: string[] }) {
  const c = useTheme();
  const pal = palette ?? c.heat;
  const rows = Math.ceil(values.length / columns);
  const W = columns * (cell + gap);
  const H = rows * (cell + gap);
  return (
    <Svg width={W} height={H}>
      {values.map((v, i) => {
        const col = Math.floor(i / rows);
        const row = i % rows;
        const idx = v == null ? 0 : Math.max(1, Math.min(pal.length - 1, Math.round(v)));
        return <Rect key={i} x={col * (cell + gap)} y={row * (cell + gap)} width={cell} height={cell} rx={3} fill={pal[idx]} />;
      })}
    </Svg>
  );
}

// ---------- Sparkline ----------
export function Sparkline({ values, width = 160, height = 40, color }: { values: (number | null)[]; width?: number; height?: number; color?: string }) {
  const c = useTheme();
  const pts = values.map((v, i) => ({ v, i })).filter((p) => p.v != null) as { v: number; i: number }[];
  if (pts.length < 2) return <View style={{ width, height }} />;
  const max = Math.max(...pts.map((p) => p.v), 1);
  const min = Math.min(...pts.map((p) => p.v), 0);
  const x = (i: number) => (i / Math.max(1, values.length - 1)) * (width - 8) + 4;
  const y = (v: number) => height - 4 - ((v - min) / Math.max(1e-6, max - min)) * (height - 8);
  const d = pts.map((p, k) => `${k ? 'L' : 'M'} ${x(p.i)} ${y(p.v)}`).join(' ');
  return (
    <Svg width={width} height={height}>
      <Path d={d} stroke={color ?? c.accent} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      {pts.map((p) => (
        <Circle key={p.i} cx={x(p.i)} cy={y(p.v)} r={2.5} fill={color ?? c.accent} />
      ))}
    </Svg>
  );
}

// ---------- Swipe to complete ("Gym" slider in the reel) ----------
export function SwipeToDone({ label, done, onDone, colors }: { label: string; done: boolean; onDone: (v: boolean) => void; colors?: [string, string] }) {
  const c = useTheme();
  const [w, setW] = useState(0);
  const knob = 46;
  const x = useState(() => new Animated.Value(0))[0];
  const max = Math.max(0, w - knob - 8);
  useEffect(() => {
    Animated.spring(x, { toValue: done ? max : 0, useNativeDriver: false, friction: 8 }).start();
  }, [done, max, x]);
  const doneRef = useRef(done);
  const maxRef = useRef(max);
  const onDoneRef = useRef(onDone);
  useLayoutEffect(() => {
    doneRef.current = done;
    maxRef.current = max;
    onDoneRef.current = onDone;
  });
  // Refs are only read inside the gesture callbacks, never during render.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 4,
      onPanResponderMove: (_, g) => {
        const base = doneRef.current ? maxRef.current : 0;
        x.setValue(Math.max(0, Math.min(maxRef.current, base + g.dx)));
      },
      onPanResponderRelease: (_, g) => {
        const base = doneRef.current ? maxRef.current : 0;
        const pos = base + g.dx;
        const next = Math.abs(g.dx) < 4 ? !doneRef.current : pos > maxRef.current * 0.6;
        Animated.spring(x, { toValue: next ? maxRef.current : 0, useNativeDriver: false, friction: 8 }).start();
        if (next !== doneRef.current) onDoneRef.current(next);
      },
    }),
  );
  const col = colors ?? ['#f7b6d2', '#f39ac0'];
  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
      style={{ height: knob + 8, borderRadius: 999, backgroundColor: c.track, borderWidth: 1, borderColor: c.border, justifyContent: 'center', overflow: 'hidden' }}
      accessibilityRole="switch"
      accessibilityState={{ checked: done }}
      accessibilityLabel={label}>
      <Animated.View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: Animated.add(x, knob + 8), overflow: 'hidden', borderRadius: 999 }}>
        <LinearGradient colors={col} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
      </Animated.View>
      <Text style={{ position: 'absolute', left: 0, right: 0, textAlign: 'center', color: c.text, fontWeight: '700', fontSize: 14 }}>
        {done ? `✓ ${label}` : `${label}  ›››`}
      </Text>
      <Animated.View
        {...pan.panHandlers}
        style={{
          position: 'absolute',
          left: 4,
          width: knob,
          height: knob,
          borderRadius: knob,
          backgroundColor: '#fff',
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ translateX: x }],
          shadowColor: '#000',
          shadowOpacity: 0.2,
          shadowRadius: 6,
          elevation: 3,
        }}>
        <Icon name={done ? 'checkmark' : 'barbell'} size={20} color="#c2507f" />
      </Animated.View>
    </View>
  );
}

/** Row of 7 dots for a habit's week */
export function WeekDots({ days, log, onToggle, labels }: { days: string[]; log: string[]; onToggle?: (d: string) => void; labels: string[] }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {days.map((d, i) => {
        const on = log.includes(d);
        return (
          <Text
            key={d}
            onPress={onToggle ? () => onToggle(d) : undefined}
            style={{
              width: 28,
              height: 28,
              borderRadius: 14,
              textAlign: 'center',
              lineHeight: 28,
              overflow: 'hidden',
              fontSize: 11,
              fontWeight: '700',
              color: on ? '#1b0f2a' : c.sub,
              backgroundColor: on ? c.accent2 : c.track,
            }}>
            {labels[i]}
          </Text>
        );
      })}
    </View>
  );
}
