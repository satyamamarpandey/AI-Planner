import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { PageHeader } from '../../components/PageHeader';
import { Check } from '../../components/tasks';
import { Btn, Chip, Field, Glass, Icon, IconBtn, Row, Screen, Segmented, Sheet, Txt } from '../../components/ui';
import { useT, type TKey } from '../../i18n';
import { addDaysKey, formatDate, fromKey, todayKey, weekKeys } from '../../lib/date';
import { fmtMoney, MONEY_CATS, moneyColor, monthKey, shiftMonth, summarizeMonth, summarizeWeek } from '../../lib/life';
import { addExpense, deleteBill, deleteExpense, deleteIncome, toggleBillPaid, upsertBill, upsertIncome } from '../../lib/lifeOps';
import { haptic } from '../../lib/tasks';
import type { Bill, Income, MoneyCat } from '../../lib/types';
import { useData, useSettings } from '../../store/data';
import { toast } from '../../store/ui';
import { radius, useTheme } from '../../theme';

const mcKey = (k: MoneyCat) => `mc${k[0].toUpperCase()}${k.slice(1)}` as TKey;
const num = (s: string) => Number(s.replace(/[^\d.,-]/g, '').replace(',', '.'));

export default function MoneyScreen() {
  const t = useT();
  const c = useTheme();
  const money = useData((s) => s.data!.money);
  const settings = useSettings();
  const cur = settings.currency || '$';
  const intl = t.language.intl;
  const f = (n: number) => fmtMoney(n, cur, intl);
  const [mode, setMode] = useState<'month' | 'week'>('month');
  const [month, setMonth] = useState(monthKey());
  const [weekStart, setWeekStart] = useState(weekKeys(new Date())[0]);
  const [income, setIncome] = useState<Partial<Income> | null>(null);
  const [bill, setBill] = useState<Partial<Bill> | null>(null);
  const [curSheet, setCurSheet] = useState(false);

  const sum = useMemo(() => summarizeMonth(money, month), [money, month]);
  const wkKeys = useMemo(() => weekKeys(fromKey(weekStart)), [weekStart]);
  const wk = useMemo(() => summarizeWeek(money, wkKeys), [money, wkKeys]);
  const monthLabel = formatDate(`${month}-01`, intl, { month: 'long', year: 'numeric' });
  const weekLabel = `${formatDate(wkKeys[0], intl, { day: 'numeric', month: 'short' })} – ${formatDate(wkKeys[6], intl, { day: 'numeric', month: 'short' })}`;
  const left = mode === 'month' ? sum.left : wk.left;
  const inc = mode === 'month' ? sum.income : wk.income;
  const spent = mode === 'month' ? sum.spent : wk.spent;
  const step = (n: number) => (mode === 'month' ? setMonth(shiftMonth(month, n)) : setWeekStart(addDaysKey(weekStart, 7 * n)));

  return (
    <Screen>
      <PageHeader title={t('money')} right={<Chip small label={`${t('currency')} ${cur}`} onPress={() => setCurSheet(true)} />} />
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { value: 'month', label: t('month') },
          { value: 'week', label: t('week') },
        ]}
      />
      <Row style={{ justifyContent: 'space-between' }}>
        <IconBtn name="chevron-back" size={18} onPress={() => step(-1)} label="prev" />
        <Txt v="h3">{mode === 'month' ? monthLabel : weekLabel}</Txt>
        <IconBtn name="chevron-forward" size={18} onPress={() => step(1)} label="next" />
      </Row>

      {/* Hero */}
      <Glass strong style={{ gap: 6 }}>
        <Txt v="caption">{mode === 'month' ? t('leftThisMonth') : t('leftThisWeek')}</Txt>
        <Text style={{ fontSize: 40, fontWeight: '800', letterSpacing: -1, color: left < 0 ? c.danger : c.text }}>{f(left)}</Text>
        <Txt v="sub">{t('incomeSpent', { i: f(inc), s: f(spent) })}</Txt>
        {left < 0 ? <Txt v="caption" color={c.danger}>{t('overBy', { n: f(-left) })}</Txt> : null}
        {mode === 'month' && sum.income > 0 ? <StackBar byCat={sum.byCat} income={sum.income} left={sum.left} f={f} /> : null}
      </Glass>

      {/* Income */}
      <Glass style={{ gap: 8 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt v="h3">💼 {t('income')}</Txt>
          <Btn small kind="ghost" icon="add" title={t('addIncome')} onPress={() => setIncome({})} />
        </Row>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {money.incomes.map((i) => (
            <Pressable key={i.id} onPress={() => setIncome(i)} style={{ flexGrow: 1, minWidth: 140, padding: 12, borderRadius: radius.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.border }}>
              <Txt v="caption">{i.name}</Txt>
              <Text style={{ color: c.text, fontSize: 20, fontWeight: '800' }}>{f(i.amount)}</Text>
            </Pressable>
          ))}
        </Row>
      </Glass>

      {/* Spending entry */}
      <SpendingCard month={month} f={f} cur={cur} />

      {/* Bills */}
      <Glass style={{ gap: 2 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <View>
            <Txt v="h3">🧾 {t('monthlyBills')}</Txt>
            <Txt v="caption">{t('billsPaid', { a: sum.billsPaid, b: money.bills.length, s: f(sum.billsTotal) })}</Txt>
          </View>
          <Btn small kind="ghost" icon="add" title={t('addBill')} onPress={() => setBill({ cat: 'bills', dueDay: 1 })} />
        </Row>
        {money.bills.map((b) => {
          const paid = b.paid.includes(month);
          return (
            <Pressable key={b.id} onPress={() => setBill(b)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
              <Check
                done={paid}
                onPress={() => {
                  haptic();
                  toggleBillPaid(b.id, month);
                }}
              />
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: moneyColor(b.cat) }} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: paid ? c.faint : c.text, fontSize: 15, textDecorationLine: paid ? 'line-through' : 'none' }}>{b.name}</Text>
                <Txt v="caption">{t('dueOn', { d: b.dueDay })}</Txt>
              </View>
              <Text style={{ color: paid ? c.faint : c.text, fontWeight: '700' }}>{f(b.amount)}</Text>
            </Pressable>
          );
        })}
      </Glass>

      {/* Where it went */}
      {mode === 'month' && sum.byCat.length ? (
        <Glass style={{ gap: 10 }}>
          <Txt v="h3">📊 {t('whereItWent')}</Txt>
          {sum.byCat.map(({ key, amount }) => {
            const pct = sum.spent ? amount / sum.spent : 0;
            return (
              <View key={key} style={{ gap: 4 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Txt v="sub">{t(mcKey(key))}</Txt>
                  <Txt v="sub">
                    {f(amount)} · {Math.round(pct * 100)}%
                  </Txt>
                </Row>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: c.track, overflow: 'hidden' }}>
                  <View style={{ width: `${Math.max(2, pct * 100)}%`, height: '100%', backgroundColor: moneyColor(key), borderRadius: 4 }} />
                </View>
              </View>
            );
          })}
        </Glass>
      ) : null}

      {/* Spending chart */}
      <Glass style={{ gap: 10 }}>
        <Txt v="h3">📈 {t('spendingByWeek')}</Txt>
        <Bars
          values={mode === 'month' ? sum.byWeek : wk.byDay}
          labels={mode === 'month' ? ['1–7', '8–14', '15–21', '22–28', '29+'] : wkKeys.map((k) => formatDate(k, intl, { weekday: 'narrow' }))}
          f={f}
        />
      </Glass>

      {income ? <IncomeSheet i={income} onClose={() => setIncome(null)} /> : null}
      {bill ? <BillSheet b={bill} onClose={() => setBill(null)} /> : null}
      {curSheet ? <CurrencySheet cur={cur} onClose={() => setCurSheet(false)} /> : null}
    </Screen>
  );
}

function StackBar({ byCat, income, left, f }: { byCat: { key: MoneyCat; amount: number }[]; income: number; left: number; f: (n: number) => string }) {
  const t = useT();
  const c = useTheme();
  const total = Math.max(income, byCat.reduce((a, b) => a + b.amount, 0));
  return (
    <View style={{ gap: 8, marginTop: 6 }}>
      <View style={{ flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden', backgroundColor: c.track }}>
        {byCat.map(({ key, amount }) => (
          <View key={key} style={{ flex: amount / total, backgroundColor: moneyColor(key) }} />
        ))}
        {left > 0 ? <View style={{ flex: left / total }} /> : null}
      </View>
      <Row gap={10} style={{ flexWrap: 'wrap' }}>
        {byCat.slice(0, 6).map(({ key, amount }) => (
          <Row key={key} gap={4}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: moneyColor(key) }} />
            <Txt v="caption">
              {t(mcKey(key))} {f(amount)}
            </Txt>
          </Row>
        ))}
        {left > 0 ? (
          <Row gap={4}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.track, borderWidth: 1, borderColor: c.border }} />
            <Txt v="caption">
              {t('left')} {f(left)}
            </Txt>
          </Row>
        ) : null}
      </Row>
    </View>
  );
}

function Bars({ values, labels, f }: { values: number[]; labels: string[]; f: (n: number) => string }) {
  const c = useTheme();
  const max = Math.max(1, ...values);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 150 }}>
      {values.map((v, i) => (
        <View key={i} style={{ flex: 1, alignItems: 'center', gap: 4, height: '100%', justifyContent: 'flex-end' }}>
          {v > 0 ? (
            <Text style={{ color: c.sub, fontSize: 10 }} numberOfLines={1}>
              {f(Math.round(v))}
            </Text>
          ) : null}
          <View style={{ width: '70%', height: `${Math.max(2, (v / max) * 78)}%`, backgroundColor: v ? c.accent : c.track, borderRadius: 6 }} />
          <Txt v="caption">{labels[i]}</Txt>
        </View>
      ))}
    </View>
  );
}

function SpendingCard({ month, f, cur }: { month: string; f: (n: number) => string; cur: string }) {
  const t = useT();
  const c = useTheme();
  const expenses = useData((s) => s.data!.money.expenses);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(todayKey());
  const [cat, setCat] = useState<MoneyCat>('groceries');
  const list = expenses.filter((e) => e.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date));
  const add = () => {
    const n = num(amount);
    if (!(n > 0)) return toast(t('amount'));
    addExpense({ amount: n, cat, note: note.trim() || undefined, date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : todayKey() });
    haptic();
    setAmount('');
    setNote('');
  };
  return (
    <Glass style={{ gap: 10 }}>
      <Txt v="h3">💳 {t('spending')}</Txt>
      <Row>
        <View style={{ flex: 2, minWidth: 0 }}>
          <Field label={t('amount')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder={`${cur}0`} />
        </View>
        <View style={{ flex: 3, minWidth: 0 }}>
          <Field label={t('whatFor')} value={note} onChangeText={setNote} onSubmitEditing={add} />
        </View>
      </Row>
      <Field label={t('date')} value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" />
      <Row gap={6} style={{ flexWrap: 'wrap' }}>
        {MONEY_CATS.map(({ key, color }) => (
          <Chip key={key} small label={t(mcKey(key))} color={color} active={cat === key} onPress={() => setCat(key)} />
        ))}
      </Row>
      <Btn icon="add" title={t('addExpense')} onPress={add} />
      {list.length === 0 ? (
        <Txt v="caption" style={{ textAlign: 'center' }}>
          {t('noExpenses')}
        </Txt>
      ) : (
        <View>
          <Txt v="caption">{t('recent')}</Txt>
          {list.slice(0, 12).map((e) => (
            <Row key={e.id} style={{ paddingVertical: 7 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: moneyColor(e.cat) }} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text }}>{e.note || t(mcKey(e.cat))}</Text>
                <Txt v="caption">{formatDate(e.date, t.language.intl, { day: 'numeric', month: 'short' })}</Txt>
              </View>
              <Text style={{ color: c.text, fontWeight: '700' }}>{f(e.amount)}</Text>
              <IconBtn name="close" size={14} onPress={() => deleteExpense(e.id)} label={t('delete')} />
            </Row>
          ))}
        </View>
      )}
    </Glass>
  );
}

function IncomeSheet({ i, onClose }: { i: Partial<Income>; onClose: () => void }) {
  const t = useT();
  const c = useTheme();
  const [name, setName] = useState(i.name ?? '');
  const [amount, setAmount] = useState(i.amount ? String(i.amount) : '');
  const save = () => {
    const n = num(amount);
    if (name.trim() && n > 0) upsertIncome({ id: i.id, name: name.trim(), amount: n });
    onClose();
  };
  return (
    <Sheet
      visible
      onClose={onClose}
      title={t('income')}
      right={i.id ? <IconBtn name="trash-outline" size={16} color={c.danger} style={{ marginRight: 8 }} label={t('delete')} onPress={() => { deleteIncome(i.id!); onClose(); }} /> : undefined}
    >
      <Field label={t('source')} value={name} onChangeText={setName} placeholder="Salary, freelance…" autoFocus={!i.id} />
      <Field label={t('amount')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
      <Btn title={t('save')} icon="checkmark" onPress={save} />
    </Sheet>
  );
}

function BillSheet({ b, onClose }: { b: Partial<Bill>; onClose: () => void }) {
  const t = useT();
  const c = useTheme();
  const [name, setName] = useState(b.name ?? '');
  const [amount, setAmount] = useState(b.amount ? String(b.amount) : '');
  const [due, setDue] = useState(String(b.dueDay ?? 1));
  const [cat, setCat] = useState<MoneyCat>(b.cat ?? 'bills');
  const save = () => {
    const n = num(amount);
    if (name.trim() && n > 0) upsertBill({ id: b.id, name: name.trim(), amount: n, cat, dueDay: Math.min(31, Math.max(1, Math.round(Number(due) || 1))) });
    onClose();
  };
  return (
    <Sheet
      visible
      onClose={onClose}
      title={b.id ? b.name : t('addBill')}
      right={b.id ? <IconBtn name="trash-outline" size={16} color={c.danger} style={{ marginRight: 8 }} label={t('delete')} onPress={() => { deleteBill(b.id!); onClose(); }} /> : undefined}
    >
      <Field label={t('name')} value={name} onChangeText={setName} placeholder="Rent, phone, Netflix…" autoFocus={!b.id} />
      <Row>
        <View style={{ flex: 1 }}>
          <Field label={t('amount')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Field label={t('dueDay')} value={due} onChangeText={setDue} keyboardType="number-pad" />
        </View>
      </Row>
      <Row gap={6} style={{ flexWrap: 'wrap' }}>
        {MONEY_CATS.map(({ key, color }) => (
          <Chip key={key} small label={t(mcKey(key))} color={color} active={cat === key} onPress={() => setCat(key)} />
        ))}
      </Row>
      <Btn title={t('save')} icon="checkmark" onPress={save} />
    </Sheet>
  );
}

function CurrencySheet({ cur, onClose }: { cur: string; onClose: () => void }) {
  const t = useT();
  const update = useData((s) => s.setSettings);
  const [v, setV] = useState(cur);
  const pick = (x: string) => {
    update({ currency: x });
    onClose();
  };
  return (
    <Sheet visible onClose={onClose} title={t('currency')}>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {['$', '₹', '€', '£', '¥', 'R$', 'Rp', 'A$', 'C$', 'CHF ', 'AED ', '₩', '₦', 'MX$'].map((x) => (
          <Chip key={x} label={x.trim()} active={x === cur} onPress={() => pick(x)} />
        ))}
      </Row>
      <Field label={t('currency')} value={v} onChangeText={setV} maxLength={5} />
      <Btn title={t('save')} icon="checkmark" onPress={() => pick(v || '$')} />
      <Row gap={6}>
        <Icon name="information-circle-outline" size={14} />
        <Txt v="caption">Symbol only. Amounts are not converted.</Txt>
      </Row>
    </Sheet>
  );
}

