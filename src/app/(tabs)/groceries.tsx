import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Share, Text, TextInput, View } from 'react-native';
import { PageHeader } from '../../components/PageHeader';
import { Check, MicButton } from '../../components/tasks';
import { Btn, Chip, Empty, Field, Glass, IconBtn, Row, Screen, SectionHeader, Sheet, Txt } from '../../components/ui';
import { useT, type TKey } from '../../i18n';
import { askCoach, hasAI } from '../../lib/assistant';
import { GROCERY_CATS, parseGroceryInput } from '../../lib/life';
import { addGroceries, clearBought, deleteGrocery, toggleGrocery, updateGrocery } from '../../lib/lifeOps';
import { haptic } from '../../lib/tasks';
import type { GroceryCat, GroceryItem } from '../../lib/types';
import { useData } from '../../store/data';
import { toast } from '../../store/ui';
import { radius, useTheme } from '../../theme';

const catKey = (k: GroceryCat) => `cat${k[0].toUpperCase()}${k.slice(1)}` as TKey;

export default function Groceries() {
  const t = useT();
  const c = useTheme();
  const items = useData((s) => s.data!.groceries);
  const freq = useData((s) => s.data!.groceryFreq);
  const [text, setText] = useState('');
  const [edit, setEdit] = useState<GroceryItem | null>(null);
  const [busy, setBusy] = useState(false);
  const open = items.filter((g) => !g.done);
  const bought = items.filter((g) => g.done);

  const again = useMemo(() => {
    const openNames = new Set(open.map((g) => g.name.toLowerCase()));
    return Object.entries(freq)
      .filter(([n, k]) => k > 0 && !openNames.has(n))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([n]) => n.charAt(0).toUpperCase() + n.slice(1));
  }, [freq, open]);

  const add = (v: string) => {
    const parsed = parseGroceryInput(v);
    if (!parsed.length) return;
    const added = addGroceries(parsed);
    haptic();
    if (added.length) toast(`🛒 ${added.map((a) => a.name).join(', ')}`);
    setText('');
  };

  const share = async () => {
    const lines = GROCERY_CATS.flatMap(({ key, emoji }) => {
      const list = open.filter((g) => g.cat === key);
      if (!list.length) return [];
      return [`${emoji} ${t(catKey(key))}`, ...list.map((g) => `☐ ${g.name}${g.qty ? ` (${g.qty})` : ''}`), ''];
    });
    await Share.share({ message: `🛒 ${t('groceries')}\n\n${lines.join('\n')}` }).catch(() => {});
  };

  const planMeals = async () => {
    if (!(await hasAI())) return toast(t('aiNotSet'));
    setBusy(true);
    try {
      const r = await askCoach('food', [
        {
          role: 'user',
          text: 'Plan simple, healthy meals for the next 5 days that fit my goals and culture, then add every missing ingredient to my grocery list with add_grocery (merge duplicates, include quantities). Reply with the meal plan in short lines.',
        },
      ]);
      toast([r.reply, ...r.applied].join('\n').slice(0, 500));
    } catch (e: any) {
      toast(e?.message ?? t('error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <PageHeader title={t('groceries')} sub={t('groceriesSub')} right={<IconBtn name="share-outline" size={18} onPress={share} label={t('shareList')} />} />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.inputBg, borderRadius: radius.pill, borderWidth: 1, borderColor: c.border, paddingLeft: 16, paddingRight: 6, paddingVertical: 5 }}>
        <Text style={{ fontSize: 16 }}>🛒</Text>
        <TextInput value={text} onChangeText={setText} placeholder={t('addItems')} placeholderTextColor={c.faint} style={{ flex: 1, minWidth: 0, color: c.text, fontSize: 15, minHeight: 40 }} onSubmitEditing={() => add(text)} submitBehavior="submit" />
        {text ? <IconBtn name="arrow-up" size={18} active onPress={() => add(text)} label={t('add')} /> : null}
        <MicButton size={18} onText={add} />
      </View>

      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        <Btn small kind="soft" icon="restaurant-outline" title={t('planMeals')} onPress={planMeals} loading={busy} />
      </Row>

      {again.length ? (
        <Glass style={{ gap: 8 }}>
          <SectionHeader title={t('buyAgain')} icon="🔁" />
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            {again.map((n) => (
              <Chip key={n} small icon="add" label={n} onPress={() => add(n)} />
            ))}
          </Row>
        </Glass>
      ) : null}

      {open.length === 0 && bought.length === 0 ? <Empty emoji="🧺" text={t('noGroceries')} /> : null}

      {open.length ? (
        <Glass style={{ gap: 2 }}>
          <SectionHeader title={t('toBuy', { n: open.length })} />
          {GROCERY_CATS.map(({ key, emoji }) => {
            const list = open.filter((g) => g.cat === key);
            if (!list.length) return null;
            return (
              <View key={key} style={{ marginTop: 8 }}>
                <Txt v="caption" style={{ marginBottom: 2 }}>
                  {emoji} {t(catKey(key))}
                </Txt>
                {list.map((g) => (
                  <ItemRow key={g.id} g={g} onEdit={() => setEdit(g)} />
                ))}
              </View>
            );
          })}
        </Glass>
      ) : null}

      {bought.length ? (
        <Glass style={{ gap: 2 }}>
          <SectionHeader
            title={t('inCart', { n: bought.length })}
            right={
              <Pressable onPress={clearBought}>
                <Txt v="caption" color={c.accent}>
                  {t('clearBought')}
                </Txt>
              </Pressable>
            }
          />
          {bought.map((g) => (
            <ItemRow key={g.id} g={g} onEdit={() => setEdit(g)} />
          ))}
        </Glass>
      ) : null}

      {edit ? <ItemSheet item={edit} onClose={() => setEdit(null)} /> : null}
      {busy ? <ActivityIndicator color={c.accent} /> : null}
    </Screen>
  );
}

function ItemRow({ g, onEdit }: { g: GroceryItem; onEdit: () => void }) {
  const c = useTheme();
  return (
    <Pressable onPress={onEdit} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, opacity: pressed ? 0.7 : 1 })}>
      <Check done={g.done} onPress={() => { haptic(); toggleGrocery(g.id); }} />
      <Text style={{ flex: 1, color: g.done ? c.faint : c.text, fontSize: 15, textDecorationLine: g.done ? 'line-through' : 'none' }}>{g.name}</Text>
      {g.qty ? <Txt v="caption">{g.qty}</Txt> : null}
    </Pressable>
  );
}

function ItemSheet({ item, onClose }: { item: GroceryItem; onClose: () => void }) {
  const t = useT();
  const c = useTheme();
  const [name, setName] = useState(item.name);
  const [qty, setQty] = useState(item.qty ?? '');
  const [cat, setCat] = useState<GroceryCat>(item.cat);
  const save = () => {
    if (name.trim()) updateGrocery(item.id, { name: name.trim(), qty: qty.trim() || undefined, cat });
    onClose();
  };
  return (
    <Sheet visible onClose={save} title={item.name} right={<IconBtn name="trash-outline" size={16} color={c.danger} style={{ marginRight: 8 }} onPress={() => { deleteGrocery(item.id); onClose(); }} label={t('delete')} />}>
      <Field label={t('name')} value={name} onChangeText={setName} />
      <Field label={t('qty')} value={qty} onChangeText={setQty} placeholder="2 kg, 6, 1 pack" />
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {GROCERY_CATS.map(({ key, emoji }) => (
          <Chip key={key} small icon={emoji} label={t(catKey(key))} active={cat === key} onPress={() => setCat(key)} />
        ))}
      </Row>
      <Btn title={t('save')} icon="checkmark" onPress={save} />
    </Sheet>
  );
}
