/** State operations for the life modules, shared by screens and AI actions. */
import { uid, useData } from '../store/data';
import { todayKey } from './date';
import { defaultRoutineDays, guessGroceryCat, monthKey } from './life';
import type { Bill, Expense, GroceryCat, GroceryItem, Income, MoneyCat, Product, Reminder, RoutineSection, RoutineStep, Rule } from './types';

const m = (fn: Parameters<ReturnType<typeof useData.getState>['mutate']>[0]) => useData.getState().mutate(fn);
const norm = (s: string) => s.trim().toLowerCase();

// ---------- Groceries ----------
export function addGroceries(items: { name: string; qty?: string; cat?: GroceryCat }[]) {
  const added: GroceryItem[] = [];
  m((d) => {
    const list = [...d.groceries];
    for (const it of items) {
      const name = it.name.trim();
      if (!name) continue;
      const idx = list.findIndex((g) => !g.done && norm(g.name) === norm(name));
      if (idx >= 0) {
        if (it.qty) list[idx] = { ...list[idx], qty: it.qty };
        continue;
      }
      const g: GroceryItem = { id: uid(), name, qty: it.qty, cat: it.cat ?? guessGroceryCat(name), done: false, addedAt: new Date().toISOString() };
      list.push(g);
      added.push(g);
    }
    return { ...d, groceries: list };
  });
  return added;
}

export function toggleGrocery(id: string) {
  m((d) => {
    const g = d.groceries.find((x) => x.id === id);
    if (!g) return d;
    const done = !g.done;
    const key = norm(g.name);
    const freq = { ...d.groceryFreq, [key]: Math.max(0, (d.groceryFreq[key] ?? 0) + (done ? 1 : -1)) };
    return { ...d, groceryFreq: freq, groceries: d.groceries.map((x) => (x.id === id ? { ...x, done } : x)) };
  });
}

export const updateGrocery = (id: string, patch: Partial<GroceryItem>) => m((d) => ({ ...d, groceries: d.groceries.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
export const deleteGrocery = (id: string) => m((d) => ({ ...d, groceries: d.groceries.filter((x) => x.id !== id) }));
export const clearBought = () => m((d) => ({ ...d, groceries: d.groceries.filter((x) => !x.done) }));

// ---------- Skin & hair ----------
export const renameRoutineDay = (day: number, label: string) =>
  m((d) => ({ ...d, selfcare: { ...d.selfcare, days: d.selfcare.days.map((x, i) => (i === day ? { ...x, label } : x)) } }));

export function addStep(day: number, section: RoutineSection, name: string, note?: string) {
  m((d) => ({
    ...d,
    selfcare: { ...d.selfcare, days: d.selfcare.days.map((x, i) => (i === day ? { ...x, [section]: [...x[section], { id: uid(), name, note }] } : x)) },
  }));
}

export function updateStep(day: number, section: RoutineSection, id: string, patch: Partial<RoutineStep>) {
  m((d) => ({
    ...d,
    selfcare: { ...d.selfcare, days: d.selfcare.days.map((x, i) => (i === day ? { ...x, [section]: x[section].map((s) => (s.id === id ? { ...s, ...patch } : s)) } : x)) },
  }));
}

export function deleteStep(day: number, section: RoutineSection, id: string) {
  m((d) => ({
    ...d,
    selfcare: { ...d.selfcare, days: d.selfcare.days.map((x, i) => (i === day ? { ...x, [section]: x[section].filter((s) => s.id !== id) } : x)) },
  }));
}

/** Move a step to another section (same day) and/or reorder by +1/-1. */
export function moveStep(day: number, from: RoutineSection, id: string, to: RoutineSection, dir: 0 | -1 | 1 = 0) {
  m((d) => {
    const days = d.selfcare.days.map((x) => ({ ...x, morning: [...x.morning], night: [...x.night], hair: [...x.hair] }));
    const src = days[day][from];
    const i = src.findIndex((s) => s.id === id);
    if (i < 0) return d;
    if (from === to && dir) {
      const j = i + dir;
      if (j < 0 || j >= src.length) return d;
      [src[i], src[j]] = [src[j], src[i]];
    } else if (from !== to) {
      const [st] = src.splice(i, 1);
      days[day][to].push(st);
    }
    return { ...d, selfcare: { ...d.selfcare, days } };
  });
}

export function copyStepToDays(day: number, section: RoutineSection, id: string, targets: number[]) {
  m((d) => {
    const st = d.selfcare.days[day][section].find((s) => s.id === id);
    if (!st) return d;
    return {
      ...d,
      selfcare: {
        ...d.selfcare,
        days: d.selfcare.days.map((x, i) =>
          targets.includes(i) && i !== day && !x[section].some((s) => norm(s.name) === norm(st.name)) ? { ...x, [section]: [...x[section], { ...st, id: uid() }] } : x,
        ),
      },
    };
  });
}

export function toggleStepDone(stepId: string, date = todayKey()) {
  m((d) => {
    const cur = d.selfcare.log[date] ?? [];
    const next = cur.includes(stepId) ? cur.filter((x) => x !== stepId) : [...cur, stepId];
    return { ...d, selfcare: { ...d.selfcare, log: { ...d.selfcare.log, [date]: next } } };
  });
}

export const resetRoutine = () => m((d) => ({ ...d, selfcare: { ...d.selfcare, days: defaultRoutineDays() } }));

export function upsertProduct(p: Partial<Product> & { name: string }) {
  m((d) => {
    const exists = p.id && d.selfcare.products.some((x) => x.id === p.id);
    const products = exists
      ? d.selfcare.products.map((x) => (x.id === p.id ? { ...x, ...p } : x))
      : [...d.selfcare.products, { type: 'other', ...p, id: uid() } as Product];
    return { ...d, selfcare: { ...d.selfcare, products } };
  });
}
export const deleteProduct = (id: string) => m((d) => ({ ...d, selfcare: { ...d.selfcare, products: d.selfcare.products.filter((x) => x.id !== id) } }));

// ---------- Money ----------
export function addExpense(e: { amount: number; cat: MoneyCat; note?: string; date?: string }) {
  const exp: Expense = { id: uid(), amount: Math.abs(e.amount), cat: e.cat, note: e.note, date: e.date ?? todayKey() };
  m((d) => ({ ...d, money: { ...d.money, expenses: [exp, ...d.money.expenses] } }));
  return exp;
}
export const deleteExpense = (id: string) => m((d) => ({ ...d, money: { ...d.money, expenses: d.money.expenses.filter((x) => x.id !== id) } }));

export function upsertBill(b: Partial<Bill> & { name: string; amount: number }) {
  m((d) => {
    const exists = b.id && d.money.bills.some((x) => x.id === b.id);
    const bills = exists
      ? d.money.bills.map((x) => (x.id === b.id ? { ...x, ...b } : x))
      : [...d.money.bills, { cat: 'bills', dueDay: 1, paid: [], ...b, id: uid() } as Bill];
    return { ...d, money: { ...d.money, bills: bills.sort((x, y) => x.dueDay - y.dueDay) } };
  });
}
export const deleteBill = (id: string) => m((d) => ({ ...d, money: { ...d.money, bills: d.money.bills.filter((x) => x.id !== id) } }));
export function toggleBillPaid(id: string, month = monthKey()) {
  m((d) => ({
    ...d,
    money: { ...d.money, bills: d.money.bills.map((b) => (b.id !== id ? b : { ...b, paid: b.paid.includes(month) ? b.paid.filter((x) => x !== month) : [...b.paid, month] })) },
  }));
}

export function upsertIncome(i: Partial<Income> & { name: string; amount: number }) {
  m((d) => {
    const exists = i.id && d.money.incomes.some((x) => x.id === i.id);
    const incomes = exists ? d.money.incomes.map((x) => (x.id === i.id ? { ...x, ...i } : x)) : [...d.money.incomes, { ...i, id: uid() } as Income];
    return { ...d, money: { ...d.money, incomes } };
  });
}
export const deleteIncome = (id: string) => m((d) => ({ ...d, money: { ...d.money, incomes: d.money.incomes.filter((x) => x.id !== id) } }));

// ---------- Rules ----------
export function addRule(text: string, emoji = '✦') {
  const r: Rule = { id: uid(), text: text.trim(), emoji };
  if (!r.text) return null;
  m((d) => (d.rules.some((x) => norm(x.text) === norm(r.text)) ? d : { ...d, rules: [...d.rules, r] }));
  return r;
}
export const updateRule = (id: string, patch: Partial<Rule>) => m((d) => ({ ...d, rules: d.rules.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
export const deleteRule = (id: string) => m((d) => ({ ...d, rules: d.rules.filter((x) => x.id !== id) }));
export function toggleRuleKept(id: string, date = todayKey()) {
  m((d) => {
    const cur = d.rulesLog[date] ?? [];
    return { ...d, rulesLog: { ...d.rulesLog, [date]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] } };
  });
}

// ---------- Reminders ----------
export function addReminder(r: Reminder) {
  m((d) => ({ ...d, reminders: [...d.reminders, r] }));
  return r;
}
export function updateReminder(id: string, patch: Partial<Reminder>) {
  m((d) => ({ ...d, reminders: d.reminders.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));
}
export function deleteReminder(id: string) {
  m((d) => ({ ...d, reminders: d.reminders.filter((r) => r.id !== id) }));
}
/** "Done" on a water reminder logs a glass. */
export function logGlass() {
  const st = useData.getState();
  const glass = st.data?.settings.glassMl ?? 250;
  st.updateDay(todayKey(), (cur) => ({ water: Math.max(0, (cur.water ?? 0) + glass) }));
  return glass;
}
