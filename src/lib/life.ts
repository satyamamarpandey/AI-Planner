/**
 * Helpers for the "Life" modules: groceries, skin & hair, money, rules.
 */
import { randomUUID } from 'expo-crypto';
import { addDaysKey, fromKey, toKey, todayKey } from './date';
import type { GroceryCat, Money, MoneyCat, Product, RoutineDay, RoutineStep, SelfCare } from './types';

const sid = () => randomUUID();
const step = (name: string, note?: string): RoutineStep => ({ id: sid(), name, note });

// ---------- Skin & hair default template ----------
export function defaultRoutineDays(): RoutineDay[] {
  const am = () => [step('Water rinse', 'Lukewarm water'), step('Vitamin C serum'), step('Moisturizer', 'Light'), step('Sunscreen SPF 50', 'Reapply every 2–3 h outdoors')];
  const recovery = () => [step('Gentle cleanser'), step('Hydrating serum', 'Hyaluronic / centella'), step('Moisturizer'), step('Eye cream')];
  const scalp = () => [step('Scalp serum', 'On dry scalp'), step('Silk pillowcase')];
  const wash = () => [step('Shampoo', 'Focus on scalp'), step('Conditioner', 'Mid-lengths to ends'), step('Hair mask', '5–10 min')];
  const d = (label: string, night: RoutineStep[], hair: RoutineStep[]): RoutineDay => ({ label, morning: am(), night, hair });
  return [
    d('Mask night · wash day', [step('Double cleanse'), step('Clay or hydrating mask', '10–15 min'), step('Moisturizer')], wash()), // Sun
    d('Exfoliate night', [step('Gentle cleanser'), step('Exfoliating toner', 'AHA/BHA, 2–3×/week'), step('Moisturizer'), step('Eye cream')], scalp()),
    d('Recovery · wash day', recovery(), wash()),
    d('Treatment night', [step('Gentle cleanser'), step('Treatment serum', 'Never with acids or retinol'), step('Moisturizer'), step('Eye cream')], scalp()),
    d('Recovery', recovery(), scalp()),
    d('Retinol night', [step('Gentle cleanser'), step('Retinol', 'Pea-size, on dry skin'), step('Moisturizer', 'Barrier cream')], scalp()),
    d('Recovery · wash day', recovery(), wash()),
  ];
}

export const emptySelfCare = (): SelfCare => ({ days: defaultRoutineDays(), log: {}, products: [] });

export function productStatus(p: Product): 'expired' | 'soon' | 'ok' {
  if (!p.openedOn || !p.useWithinMonths) return 'ok';
  const exp = fromKey(p.openedOn);
  exp.setMonth(exp.getMonth() + p.useWithinMonths);
  const days = (exp.getTime() - Date.now()) / 86400000;
  if (days < 0) return 'expired';
  if (days < 30) return 'soon';
  return 'ok';
}

// ---------- Groceries ----------
const GROCERY_WORDS: [GroceryCat, RegExp][] = [
  ['produce', /\b(apple|banana|orange|lemon|lime|tomato|onion|potato|garlic|ginger|spinach|lettuce|carrot|cucumber|avocado|berr|grape|mango|pepper|chilli|chili|broccoli|herb|coriander|mint|fruit|veg|salad|aloo|pyaz|pyaaz|tamatar|sabzi|dhaniya|palak|kela|seb|manzana|plátano|platano|tomate|cebolla|papa|patata|fruta|verdura|pomme|banane|oignon|légume|apfel|zwiebel|kartoffel|gemüse|maçã|cebola|batata)/i],
  ['dairy', /\b(milk|egg|cheese|yog|curd|butter|cream|paneer|ghee|doodh|dahi|anda|ande|makhan|leche|huevo|queso|mantequilla|lait|œuf|oeuf|fromage|beurre|milch|ei|käse|kaese|leite|ovo|queijo|manteiga)/i],
  ['meat', /\b(chicken|beef|pork|mutton|lamb|fish|salmon|tuna|prawn|shrimp|turkey|bacon|sausage|meat|murgh|machli|pollo|carne|pescado|poulet|viande|poisson|hähnchen|fleisch|fisch|frango|peixe)/i],
  ['bakery', /\b(bread|bun|bagel|croissant|cake|muffin|tortilla|roti|pav|naan|pan\b|pain|brot|pão|pao)/i],
  ['frozen', /\b(frozen|ice cream|peas frozen|pizza|congelad|surgel|tiefkühl)/i],
  ['drinks', /\b(water|juice|soda|coffee|tea|beer|wine|cola|chai|coconut water|agua|zumo|jugo|café|cafe|té|eau|jus|thé|wasser|saft|kaffee|tee|água|suco)/i],
  ['household', /\b(detergent|soap|dish|tissue|toilet|paper towel|bin bag|trash bag|cleaner|bleach|sponge|foil|battery|bulb|jabun|sabun|jabón|jabon|lessive|savon|spülmittel|seife|sabão)/i],
  ['personal', /\b(shampoo|toothpaste|toothbrush|deodorant|razor|lotion|sunscreen|pad|tampon|floss|conditioner|cream for)/i],
  ['pantry', /\b(rice|pasta|flour|atta|dal|lentil|bean|chana|rajma|oil|salt|sugar|spice|masala|cereal|oat|honey|jam|sauce|ketchup|noodle|nut|almond|peanut|biscuit|cookie|chips|snack|chawal|cheeni|tel|arroz|harina|aceite|azúcar|riz|farine|huile|sucre|reis|mehl|öl|zucker|feijão|farinha|açúcar)/i],
];

export function guessGroceryCat(name: string): GroceryCat {
  return GROCERY_WORDS.find(([, re]) => re.test(name))?.[0] ?? 'other';
}

/** "milk, 6 eggs, 2 kg rice and bread" → [{name:'Milk'}, {name:'Eggs', qty:'6'}, ...] */
export function parseGroceryInput(input: string): { name: string; qty?: string; cat: GroceryCat }[] {
  return input
    .split(/,|\n|;|\band\b|\baur\b|\by\b|\bet\b|\bund\b|\be\b/i)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((raw) => {
      const m = /^(\d+(?:[.,]\d+)?\s*(?:kg|g|gm|l|ltr|ml|lb|lbs|oz|pcs|pack|packs|dozen|x)?)\s+(.+)$/i.exec(raw) ?? /^(.+?)\s+(?:x\s*)?(\d+(?:[.,]\d+)?\s*(?:kg|g|l|ml|pcs|pack)?)$/i.exec(raw);
      let name = raw;
      let qty: string | undefined;
      if (m) {
        if (/^\d/.test(m[1])) {
          qty = m[1].trim();
          name = m[2];
        } else {
          name = m[1];
          qty = m[2].trim();
        }
      }
      name = name.charAt(0).toUpperCase() + name.slice(1);
      return { name, qty, cat: guessGroceryCat(name) };
    });
}

export const GROCERY_CATS: { key: GroceryCat; emoji: string }[] = [
  { key: 'produce', emoji: '🥬' },
  { key: 'dairy', emoji: '🥛' },
  { key: 'meat', emoji: '🍗' },
  { key: 'bakery', emoji: '🍞' },
  { key: 'pantry', emoji: '🥫' },
  { key: 'frozen', emoji: '🧊' },
  { key: 'drinks', emoji: '🧃' },
  { key: 'household', emoji: '🧽' },
  { key: 'personal', emoji: '🧴' },
  { key: 'other', emoji: '🛒' },
];

// ---------- Money ----------
export const MONEY_CATS: { key: MoneyCat; color: string }[] = [
  { key: 'groceries', color: '#5aa469' },
  { key: 'rent', color: '#2f6fb7' },
  { key: 'gas', color: '#d97a2b' },
  { key: 'bills', color: '#6b4fd1' },
  { key: 'loans', color: '#2a9d8f' },
  { key: 'fun', color: '#d4a72c' },
  { key: 'clothes', color: '#e0679f' },
  { key: 'food', color: '#c2554a' },
  { key: 'health', color: '#4bb3c9' },
  { key: 'other', color: '#9a9a9a' },
];
export const moneyColor = (k: MoneyCat) => MONEY_CATS.find((c) => c.key === k)?.color ?? '#999';

export const emptyMoney = (): Money => ({ incomes: [], bills: [], expenses: [] });

export function currencyFor(lang: string): string {
  return ({ hi: '₹', hinglish: '₹', bn: '₹', ta: '₹', es: '€', fr: '€', de: '€', pt: 'R$', id: 'Rp' } as Record<string, string>)[lang] ?? '$';
}

export function fmtMoney(n: number, cur: string, intl = 'en-US') {
  const abs = Math.abs(n);
  const whole = Math.abs(abs - Math.round(abs)) < 0.005;
  const s = abs.toLocaleString(intl, { maximumFractionDigits: whole ? 0 : 2, minimumFractionDigits: whole ? 0 : 2 });
  return `${n < 0 ? '−' : ''}${cur}${s}`;
}

export const monthKey = (d = new Date()) => toKey(d).slice(0, 7);

export interface MonthSummary {
  income: number;
  billsTotal: number;
  expensesTotal: number;
  spent: number;
  left: number;
  byCat: { key: MoneyCat; amount: number }[];
  byWeek: number[];
  billsPaid: number;
}

/** Summary for a calendar month. Bills count toward "spent" for the month they are due. */
export function summarizeMonth(money: Money, month: string): MonthSummary {
  const income = money.incomes.reduce((a, b) => a + b.amount, 0);
  const exps = money.expenses.filter((e) => e.date.startsWith(month));
  const billsTotal = money.bills.reduce((a, b) => a + b.amount, 0);
  const expensesTotal = exps.reduce((a, b) => a + b.amount, 0);
  const cats = new Map<MoneyCat, number>();
  money.bills.forEach((b) => cats.set(b.cat, (cats.get(b.cat) ?? 0) + b.amount));
  exps.forEach((e) => cats.set(e.cat, (cats.get(e.cat) ?? 0) + e.amount));
  const byWeek = [0, 0, 0, 0, 0];
  exps.forEach((e) => {
    const w = Math.min(4, Math.floor((Number(e.date.slice(8, 10)) - 1) / 7));
    byWeek[w] += e.amount;
  });
  money.bills.forEach((b) => {
    const w = Math.min(4, Math.floor((Math.max(1, Math.min(31, b.dueDay)) - 1) / 7));
    byWeek[w] += b.amount;
  });
  const spent = billsTotal + expensesTotal;
  return {
    income,
    billsTotal,
    expensesTotal,
    spent,
    left: income - spent,
    byCat: [...cats.entries()].map(([key, amount]) => ({ key, amount })).sort((a, b) => b.amount - a.amount),
    byWeek,
    billsPaid: money.bills.filter((b) => b.paid.includes(month)).length,
  };
}

/** Week view: expenses dated in the week + bills due in the week; weekly income = monthly / 4.33. */
export function summarizeWeek(money: Money, keys: string[]) {
  // A bill "due on the 31st" falls on the last day of shorter months (30th, 28th/29th in Feb).
  const dueOn = (k: string, dueDay: number) => {
    const last = new Date(Number(k.slice(0, 4)), Number(k.slice(5, 7)), 0).getDate();
    return Number(k.slice(8, 10)) === Math.min(Math.max(1, dueDay), last);
  };
  const exps = money.expenses.filter((e) => keys.includes(e.date));
  const bills = money.bills.filter((b) => keys.some((k) => dueOn(k, b.dueDay)));
  const spent = exps.reduce((a, b) => a + b.amount, 0) + bills.reduce((a, b) => a + b.amount, 0);
  const income = money.incomes.reduce((a, b) => a + b.amount, 0) / 4.33;
  const byDay = keys.map((k) => exps.filter((e) => e.date === k).reduce((a, b) => a + b.amount, 0) + money.bills.filter((b) => dueOn(k, b.dueDay)).reduce((a, b) => a + b.amount, 0));
  return { income, spent, left: income - spent, byDay };
}

export function shiftMonth(month: string, n: number) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return monthKey(d);
}

// ---------- Rules ----------
export const RULE_IDEAS: [string, string][] = [
  ['📵', 'No phone for the first 30 minutes of the day'],
  ['🛏️', 'No screens in bed'],
  ['💸', 'Pay yourself first: save before you spend'],
  ['🛒', 'Wait 48 hours before any non-essential purchase'],
  ['🥗', 'Protein and veg with every meal'],
  ['💧', 'A glass of water before every coffee'],
  ['🚶', 'Walk after lunch'],
  ['⏱️', 'If it takes under 2 minutes, do it now'],
  ['🧠', 'Hardest task first, before messages'],
  ['🙅', 'Say no to anything that is not a clear yes'],
];

export function ruleStreak(log: Record<string, string[]>, id: string): number {
  let k = todayKey();
  if (!log[k]?.includes(id)) k = addDaysKey(k, -1);
  let n = 0;
  while (log[k]?.includes(id)) {
    n++;
    k = addDaysKey(k, -1);
  }
  return n;
}
