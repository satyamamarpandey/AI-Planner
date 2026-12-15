import { useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { PageHeader } from '../../components/PageHeader';
import { Check } from '../../components/tasks';
import { Btn, Chip, Empty, Field, Glass, Icon, IconBtn, Row, Screen, Segmented, Sheet, Txt } from '../../components/ui';
import { useT, type TKey } from '../../i18n';
import { confirmAction } from '../../lib/confirm';
import { addDaysKey, formatDate, todayKey } from '../../lib/date';
import { productStatus } from '../../lib/life';
import {
  addStep,
  copyStepToDays,
  deleteProduct,
  deleteStep,
  moveStep,
  renameRoutineDay,
  resetRoutine,
  toggleStepDone,
  updateStep,
  upsertProduct,
} from '../../lib/lifeOps';
import { haptic } from '../../lib/tasks';
import type { Product, ProductType, RoutineSection, RoutineStep } from '../../lib/types';
import { EMPTY_LIST, useData } from '../../store/data';
import { toast } from '../../store/ui';
import { radius, useTheme } from '../../theme';

const SECTIONS: { key: RoutineSection; label: TKey; emoji: string }[] = [
  { key: 'morning', label: 'morningSkin', emoji: '☀️' },
  { key: 'night', label: 'nightSkin', emoji: '🌙' },
  { key: 'hair', label: 'hair', emoji: '💇' },
];
const TYPES: ProductType[] = ['cleanser', 'toner', 'serum', 'moisturizer', 'spf', 'treatment', 'mask', 'eye', 'hair', 'other'];
const typeKey = (k: ProductType) => `type${k === 'spf' ? 'Spf' : k[0].toUpperCase() + k.slice(1)}` as TKey;
/** Monday-first display order of JS weekday indexes. */
const ORDER = [1, 2, 3, 4, 5, 6, 0];

/** Date key for weekday `w` in the current (Mon-start) week. */
function dateForWeekday(w: number) {
  const dow = new Date().getDay();
  return addDaysKey(todayKey(), ((w + 6) % 7) - ((dow + 6) % 7));
}

export default function SelfCare() {
  const t = useT();
  const [tab, setTab] = useState<'routine' | 'products'>('routine');
  const count = useData((s) => s.data!.selfcare.products.length);
  return (
    <Screen>
      <PageHeader title={t('skinHair')} />
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'routine', label: t('routine') },
          { value: 'products', label: `${t('products')} ${count}` },
        ]}
      />
      {tab === 'routine' ? <Routine /> : <Products />}
    </Screen>
  );
}

function Routine() {
  const narrow = useWindowDimensions().width < 380;
  const t = useT();
  const c = useTheme();
  const days = useData((s) => s.data!.selfcare.days);
  const [day, setDay] = useState(new Date().getDay());
  const [rename, setRename] = useState(false);
  const [edit, setEdit] = useState<{ section: RoutineSection; step: RoutineStep } | null>(null);
  const [adding, setAdding] = useState<RoutineSection | null>(null);
  const date = dateForWeekday(day);
  const done = useData((s) => s.data!.selfcare.log[date] ?? EMPTY_LIST) as readonly string[];
  const today = new Date().getDay();
  const cur = days[day];

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
        {ORDER.map((w) => {
          const active = w === day;
          return (
            <Pressable
              key={w}
              onPress={() => setDay(w)}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 9,
                borderRadius: radius.md,
                backgroundColor: active ? c.activeBg : c.card,
                borderWidth: 1,
                borderColor: active ? c.activeBg : c.border,
                minWidth: 92,
              }}
            >
              <Text style={{ color: active ? c.onActive : c.text, fontWeight: '700', fontSize: 13 }}>
                {formatDate(dateForWeekday(w), t.language.intl, { weekday: 'short' })}
                {w === today ? ' •' : ''}
              </Text>
              <Text numberOfLines={1} style={{ color: active ? c.onActive : c.sub, fontSize: 11, opacity: 0.85, maxWidth: 130 }}>
                {days[w].label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Row style={{ justifyContent: 'space-between' }}>
        <Txt v="h2" style={{ flex: 1 }} numberOfLines={2}>
          {formatDate(date, t.language.intl, { weekday: 'long' })} · {cur.label}
        </Txt>
        {narrow ? (
          <IconBtn name="pencil-outline" size={16} onPress={() => setRename(true)} label={t('renameDay')} />
        ) : (
          <Btn small kind="ghost" icon="pencil-outline" title={t('renameDay')} onPress={() => setRename(true)} />
        )}
      </Row>

      {SECTIONS.map(({ key, label, emoji }) => {
        const steps = cur[key];
        const n = steps.filter((s) => done.includes(s.id)).length;
        return (
          <Glass key={key} style={{ gap: 2 }}>
            <Row style={{ justifyContent: 'space-between', marginBottom: 4 }}>
              <Txt v="h3">
                {emoji} {t(label)}
              </Txt>
              <Txt v="caption" color={n === steps.length && n > 0 ? c.good : c.sub}>
                {n}/{steps.length}
              </Txt>
            </Row>
            {steps.map((s) => {
              const ok = done.includes(s.id);
              return (
                <Row key={s.id} style={{ paddingVertical: 7 }} gap={12}>
                  <Check
                    done={ok}
                    onPress={() => {
                      haptic();
                      toggleStepDone(s.id, date);
                    }}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: ok ? c.faint : c.text, fontSize: 15, textDecorationLine: ok ? 'line-through' : 'none' }}>{s.name}</Text>
                    {s.note ? <Txt v="caption">{s.note}</Txt> : null}
                  </View>
                  <IconBtn name="swap-horizontal" size={16} onPress={() => setEdit({ section: key, step: s })} label={t('editStep')} />
                </Row>
              );
            })}
            <Pressable onPress={() => setAdding(key)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 }}>
              <Icon name="add" size={18} color={c.sub} />
              <Txt v="sub">{t('addStep')}</Txt>
            </Pressable>
          </Glass>
        );
      })}

      <Txt v="caption" style={{ textAlign: 'center' }}>
        {t('routineHint')}
      </Txt>
      <Btn
        kind="ghost"
        icon="refresh"
        title={t('resetRoutine')}
        onPress={() => confirmAction(t('resetRoutine'), t('resetRoutineConfirm'), () => resetRoutine(), t('done'), t('cancel'))}
      />

      {rename ? <RenameSheet day={day} label={cur.label} onClose={() => setRename(false)} /> : null}
      {adding ? <StepSheet day={day} section={adding} onClose={() => setAdding(null)} /> : null}
      {edit ? <StepSheet day={day} section={edit.section} step={edit.step} onClose={() => setEdit(null)} /> : null}
    </>
  );
}

function RenameSheet({ day, label, onClose }: { day: number; label: string; onClose: () => void }) {
  const t = useT();
  const [v, setV] = useState(label);
  const save = () => {
    if (v.trim()) renameRoutineDay(day, v.trim());
    onClose();
  };
  return (
    <Sheet visible onClose={onClose} title={t('renameDay')}>
      <Field label={t('dayName')} value={v} onChangeText={setV} autoFocus onSubmitEditing={save} />
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {['Exfoliate night', 'Retinol night', 'Treatment night', 'Mask night', 'Recovery', 'Wash day'].map((x) => (
          <Chip key={x} small label={x} onPress={() => setV(x)} />
        ))}
      </Row>
      <Btn title={t('save')} icon="checkmark" onPress={save} />
    </Sheet>
  );
}

function StepSheet({ day, section, step, onClose }: { day: number; section: RoutineSection; step?: RoutineStep; onClose: () => void }) {
  const t = useT();
  const c = useTheme();
  const [name, setName] = useState(step?.name ?? '');
  const [note, setNote] = useState(step?.note ?? '');
  const [targets, setTargets] = useState<number[]>([]);
  const save = () => {
    const n = name.trim();
    if (!n) return onClose();
    if (step) updateStep(day, section, step.id, { name: n, note: note.trim() || undefined });
    else addStep(day, section, n, note.trim() || undefined);
    onClose();
  };
  return (
    <Sheet
      visible
      onClose={onClose}
      title={step ? t('editStep') : t('addStep')}
      right={
        step ? (
          <IconBtn
            name="trash-outline"
            size={16}
            color={c.danger}
            style={{ marginRight: 8 }}
            label={t('delete')}
            onPress={() => {
              deleteStep(day, section, step.id);
              onClose();
            }}
          />
        ) : undefined
      }
    >
      <Field label={t('stepName')} value={name} onChangeText={setName} autoFocus={!step} onSubmitEditing={save} />
      <Field label={t('stepNote')} value={note} onChangeText={setNote} />
      {step ? (
        <>
          <Txt v="caption">{t('moveTo')}</Txt>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            <Chip small icon="arrow-up" label="↑" onPress={() => moveStep(day, section, step.id, section, -1)} />
            <Chip small icon="arrow-down" label="↓" onPress={() => moveStep(day, section, step.id, section, 1)} />
            {SECTIONS.filter((s) => s.key !== section).map((s) => (
              <Chip
                key={s.key}
                small
                icon={s.emoji}
                label={t(s.label)}
                onPress={() => {
                  moveStep(day, section, step.id, s.key);
                  onClose();
                }}
              />
            ))}
          </Row>
          <Txt v="caption">{t('copyToDays')}</Txt>
          <Row gap={6} style={{ flexWrap: 'wrap' }}>
            {ORDER.filter((w) => w !== day).map((w) => (
              <Chip
                key={w}
                small
                active={targets.includes(w)}
                label={formatDate(dateForWeekday(w), t.language.intl, { weekday: 'short' })}
                onPress={() => setTargets((x) => (x.includes(w) ? x.filter((y) => y !== w) : [...x, w]))}
              />
            ))}
          </Row>
          {targets.length ? (
            <Btn
              small
              kind="soft"
              icon="copy-outline"
              title={t('copyToDays')}
              onPress={() => {
                copyStepToDays(day, section, step.id, targets);
                setTargets([]);
                toast(`✓ ${t('copied')}`);
              }}
            />
          ) : null}
        </>
      ) : null}
      <Btn title={t('save')} icon="checkmark" onPress={save} />
    </Sheet>
  );
}

function Products() {
  const t = useT();
  const c = useTheme();
  const products = useData((s) => s.data!.selfcare.products);
  const [edit, setEdit] = useState<Partial<Product> | null>(null);
  return (
    <>
      <Btn icon="add" title={t('newProduct')} kind="soft" onPress={() => setEdit({ type: 'serum' })} />
      {products.length === 0 ? <Empty emoji="🧴" text={t('noProducts')} /> : null}
      {TYPES.map((ty) => {
        const list = products.filter((p) => p.type === ty);
        if (!list.length) return null;
        return (
          <Glass key={ty} style={{ gap: 2 }}>
            <Txt v="caption">{t(typeKey(ty))}</Txt>
            {list.map((p) => {
              const st = productStatus(p);
              return (
                <Pressable key={p.id} onPress={() => setEdit(p)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: c.text, fontSize: 15, fontWeight: '600' }}>{p.name}</Text>
                    {p.brand || p.notes ? <Txt v="caption">{[p.brand, p.notes].filter(Boolean).join(' · ')}</Txt> : null}
                  </View>
                  {st !== 'ok' ? (
                    <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99, backgroundColor: st === 'expired' ? c.danger : c.warn }}>
                      <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{st === 'expired' ? t('expired') : t('expiresSoon')}</Text>
                    </View>
                  ) : null}
                  <Icon name="chevron-forward" size={16} color={c.faint} />
                </Pressable>
              );
            })}
          </Glass>
        );
      })}
      {edit ? <ProductSheet p={edit} onClose={() => setEdit(null)} /> : null}
    </>
  );
}

function ProductSheet({ p, onClose }: { p: Partial<Product>; onClose: () => void }) {
  const t = useT();
  const c = useTheme();
  const [name, setName] = useState(p.name ?? '');
  const [brand, setBrand] = useState(p.brand ?? '');
  const [notes, setNotes] = useState(p.notes ?? '');
  const [type, setType] = useState<ProductType>(p.type ?? 'serum');
  const [opened, setOpened] = useState(p.openedOn ?? '');
  const [months, setMonths] = useState(p.useWithinMonths ? String(p.useWithinMonths) : '');
  const save = () => {
    if (name.trim()) {
      upsertProduct({
        id: p.id,
        name: name.trim(),
        brand: brand.trim() || undefined,
        notes: notes.trim() || undefined,
        type,
        openedOn: /^\d{4}-\d{2}-\d{2}$/.test(opened) ? opened : undefined,
        useWithinMonths: Number(months) > 0 ? Number(months) : undefined,
      });
    }
    onClose();
  };
  return (
    <Sheet
      visible
      onClose={onClose}
      title={p.id ? t('editProduct') : t('newProduct')}
      right={
        p.id ? (
          <IconBtn
            name="trash-outline"
            size={16}
            color={c.danger}
            style={{ marginRight: 8 }}
            label={t('delete')}
            onPress={() => {
              deleteProduct(p.id!);
              onClose();
            }}
          />
        ) : undefined
      }
    >
      <Field label={t('name')} value={name} onChangeText={setName} autoFocus={!p.id} />
      <Field label={t('brand')} value={brand} onChangeText={setBrand} />
      <Txt v="caption">{t('productType')}</Txt>
      <Row gap={6} style={{ flexWrap: 'wrap' }}>
        {TYPES.map((ty) => (
          <Chip key={ty} small label={t(typeKey(ty))} active={type === ty} onPress={() => setType(ty)} />
        ))}
      </Row>
      <Row>
        <View style={{ flex: 1 }}>
          <Field label={t('openedOn')} value={opened} onChangeText={setOpened} placeholder="YYYY-MM-DD" right={<IconBtn name="today-outline" size={16} onPress={() => setOpened(todayKey())} label={t('today')} />} />
        </View>
        <View style={{ flex: 1, minWidth: 0, maxWidth: 140 }}>
          <Field label={t('useWithin')} value={months} onChangeText={setMonths} keyboardType="number-pad" placeholder="12" />
        </View>
      </Row>
      <Field label={t('stepNote')} value={notes} onChangeText={setNotes} />
      <Btn title={t('save')} icon="checkmark" onPress={save} />
    </Sheet>
  );
}
