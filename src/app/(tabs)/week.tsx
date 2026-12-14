import { useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { TaskRow } from '../../components/tasks';
import { Chip, Glass, IconBtn, Row, SectionHeader, Screen, Txt } from '../../components/ui';
import { useT } from '../../i18n';
import { addDays, formatDate, fromKey, pad, timeToMin, todayKey, weekKeys } from '../../lib/date';
import { sortTasks } from '../../lib/tasks';
import type { CalendarKind, Task } from '../../lib/types';
import { useData } from '../../store/data';
import { useUI } from '../../store/ui';
import { CAL_COLORS, useTheme } from '../../theme';

const START = 6;
const END = 24;
const HOUR_H = 48;
const CALS: CalendarKind[] = ['work', 'personal', 'family', 'health', 'study'];

export default function Week() {
  const t = useT();
  const c = useTheme();
  const { width } = useWindowDimensions();
  const tasks = useData((s) => s.data!.tasks);
  const monday = useData((s) => s.data!.settings.weekStartsMonday);
  const openEditor = useUI((s) => s.openEditor);
  const [anchor, setAnchor] = useState(new Date());
  const [cals, setCals] = useState<CalendarKind[]>(CALS);
  const [selected, setSelected] = useState(todayKey());
  const days = weekKeys(anchor, monday);
  const today = todayKey();
  const visible = tasks.filter((x) => cals.includes(x.calendar));
  const gutter = 34;
  // Measure the real space instead of guessing paddings/sidebars; scroll sideways on very narrow phones.
  const [gridW, setGridW] = useState(Math.min(width, 1100) - 60 - (width >= 900 ? 220 : 0));
  const colW = Math.max(34, Math.floor((gridW - gutter) / 7));
  const overflow = colW * 7 + gutter > gridW + 1;
  const intl = t.language.intl;

  const timed = (k: string) => visible.filter((x) => x.date === k && x.time);
  const allDay = (k: string) => visible.filter((x) => x.date === k && !x.time && !x.done);

  // Eisenhower matrix for open tasks this week
  const weekOpen = visible.filter((x) => !x.done && x.date && x.date >= days[0] && x.date <= days[6]);
  const quad = (imp: boolean, urg: boolean) => weekOpen.filter((x) => !!x.important === imp && !!x.urgent === urg);

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Txt v="h1">{t('myWeek')}</Txt>
          <Txt v="caption">{t('weekOf', { d: formatDate(days[0], intl, { day: 'numeric', month: 'short' }) })}</Txt>
        </View>
        <Row gap={8}>
          <IconBtn name="chevron-back" size={18} onPress={() => setAnchor(addDays(anchor, -7))} />
          <IconBtn name="today-outline" size={18} onPress={() => { setAnchor(new Date()); setSelected(today); }} label={t('today')} />
          <IconBtn name="chevron-forward" size={18} onPress={() => setAnchor(addDays(anchor, 7))} />
        </Row>
      </Row>

      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {CALS.map((k) => (
          <Chip key={k} small icon="ellipse" color={CAL_COLORS[k]} label={t(k)} active={cals.includes(k)} onPress={() => setCals((cs) => (cs.includes(k) ? cs.filter((x) => x !== k) : [...cs, k]))} />
        ))}
      </Row>

      <Glass padding={width < 360 ? 8 : 14} style={{ gap: 8 }}>
        <View onLayout={(e) => setGridW(e.nativeEvent.layout.width)} />
        <ScrollView horizontal scrollEnabled={overflow} showsHorizontalScrollIndicator={overflow} contentContainerStyle={{ flexDirection: 'column', gap: 8 }}>
        {/* day headers */}
        <View style={{ flexDirection: 'row', paddingLeft: gutter }}>
          {days.map((k) => {
            const d = fromKey(k);
            const on = k === selected;
            const isToday = k === today;
            return (
              <Pressable key={k} onPress={() => setSelected(k)} style={{ width: colW, alignItems: 'center', gap: 2, paddingVertical: 4, borderRadius: 12, backgroundColor: on ? c.cardStrong : 'transparent' }}>
                <Text style={{ color: c.sub, fontSize: 11 }} maxFontSizeMultiplier={1.2}>{d.toLocaleDateString(intl, { weekday: 'short' }).slice(0, 3)}</Text>
                <Text style={{ color: isToday ? c.accent2 : c.text, fontSize: 16, fontWeight: '700' }} maxFontSizeMultiplier={1.2}>{d.getDate()}</Text>
                <View style={{ flexDirection: 'row', gap: 2, height: 5 }}>
                  {allDay(k)
                    .slice(0, 3)
                    .map((x) => (
                      <View key={x.id} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: CAL_COLORS[x.calendar] }} />
                    ))}
                </View>
              </Pressable>
            );
          })}
        </View>
        {/* grid */}
        <View style={{ flexDirection: 'row', height: (END - START) * HOUR_H }}>
          <View style={{ width: gutter, transform: [{ translateY: -6 }] }}>
            {Array.from({ length: END - START }, (_, i) => (
              <Text key={i} style={{ height: HOUR_H, color: c.faint, fontSize: 10 }} maxFontSizeMultiplier={1}>
                {pad(START + i)}
              </Text>
            ))}
          </View>
          {days.map((k) => (
            <View key={k} style={{ width: colW, borderLeftWidth: 1, borderColor: c.border, backgroundColor: k === today ? c.accent + '10' : 'transparent' }}>
              {Array.from({ length: END - START }, (_, i) => (
                <Pressable
                  key={i}
                  onPress={() => openEditor({ draft: { date: k, time: `${pad(START + i)}:00`, durationMin: 60 } })}
                  style={{ height: HOUR_H, borderTopWidth: 1, borderColor: c.border, opacity: 0.6 }}
                />
              ))}
              {timed(k).map((x) => (
                <Block key={x.id} task={x} width={colW} onPress={() => openEditor({ id: x.id })} />
              ))}
              {k === today ? <NowLine /> : null}
            </View>
          ))}
        </View>
        </ScrollView>
        <Txt v="caption">{t('tapToAdd')}</Txt>
      </Glass>

      <Glass style={{ gap: 2 }}>
        <SectionHeader title={`${t('agenda')} · ${formatDate(selected, intl, { weekday: 'long', day: 'numeric', month: 'short' })}`} icon="🗓" right={<IconBtn name="add" size={14} onPress={() => openEditor({ draft: { date: selected } })} />} />
        {visible
          .filter((x) => x.date === selected)
          .sort(sortTasks)
          .map((x) => (
            <TaskRow key={x.id} task={x} />
          ))}
      </Glass>

      <SectionHeader title={t('matrix')} icon="🧭" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {(
          [
            [true, true, 'doFirst', c.danger],
            [true, false, 'schedule', c.accent],
            [false, true, 'delegate', c.warn],
            [false, false, 'drop', c.faint],
          ] as const
        ).map(([imp, urg, label, color]) => (
          <Glass key={label} style={{ flexBasis: '47%', flexGrow: 1, gap: 4, minHeight: 110 }} padding={12}>
            <Txt v="label" color={color}>
              {t(label)} · {quad(imp, urg).length}
            </Txt>
            {quad(imp, urg)
              .slice(0, 5)
              .map((x) => (
                <Text key={x.id} onPress={() => openEditor({ id: x.id })} style={{ color: c.text, fontSize: 13 }} numberOfLines={1}>
                  • {x.title}
                </Text>
              ))}
          </Glass>
        ))}
      </View>
    </Screen>
  );
}

function Block({ task, width, onPress }: { task: Task; width: number; onPress: () => void }) {
  const c = useTheme();
  const m = timeToMin(task.time)!;
  const top = ((m - START * 60) / 60) * HOUR_H;
  if (top < 0) return null;
  const h = Math.max(22, ((task.durationMin ?? 30) / 60) * HOUR_H - 2);
  const col = CAL_COLORS[task.calendar];
  return (
    <Pressable
      onPress={onPress}
      style={{
        position: 'absolute',
        top,
        left: 2,
        width: width - 4,
        height: h,
        borderRadius: 8,
        padding: 3,
        backgroundColor: col + (c.dark ? '55' : '88'),
        borderLeftWidth: 3,
        borderLeftColor: col,
        opacity: task.done ? 0.45 : 1,
        overflow: 'hidden',
      }}>
      <Text style={{ color: c.text, fontSize: 10, fontWeight: '700' }} numberOfLines={h > 30 ? 3 : 1}>
        {task.title}
      </Text>
      {h > 34 ? <Text style={{ color: c.sub, fontSize: 9 }}>{task.time}</Text> : null}
    </Pressable>
  );
}

function NowLine() {
  const c = useTheme();
  const now = new Date();
  const top = ((now.getHours() * 60 + now.getMinutes() - START * 60) / 60) * HOUR_H;
  if (top < 0) return null;
  return <View pointerEvents="none" style={{ position: 'absolute', top, left: 0, right: 0, height: 2, backgroundColor: c.accent2 }} />;
}
