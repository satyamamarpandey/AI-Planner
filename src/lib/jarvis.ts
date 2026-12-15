/**
 * The assistant's brain. Turns one sentence (typed or spoken) into actions in the right place,
 * and answers questions about the user's day from local data, offline.
 * With an AI key it hands anything it does not clearly understand to the AI planner,
 * which can use every action in assistant.ts.
 */
import { translate, type TKey } from '../i18n';
import { useAuth } from '../store/auth';
import { useData } from '../store/data';
import { askCoach, hasAI } from './assistant';
import { addDaysKey, greetingKey, todayKey } from './date';
import { fmtMoney, monthKey, summarizeMonth } from './life';
import { addExpense, addGroceries, addReminder, addRule, toggleStepDone, upsertBill, upsertIncome } from './lifeOps';
import { ensurePermission, syncSystemNotifications } from './notifications';
import { intervalLabel, presetReminder } from './reminders';
import { parseQuickAdd } from './nlp';
import { routeInput, type RouteResult, type Screen } from './router';
import { createTask, sortTasks, toggleTask } from './tasks';
import type { Task } from './types';

export interface CommandResult {
  /** Short sentence for speech and the chat bubble. */
  reply: string;
  /** Change log lines ("✅ Call mom · 18:00"). */
  applied: string[];
  /** Route to open, e.g. '/money'. */
  route?: string;
  focus?: { minutes?: number; taskId?: string };
  /** The user ended the conversation. */
  stop?: boolean;
  /** Where the input was routed (for tests and toasts). */
  kind: string;
}

const L = () => useData.getState().data?.settings.lang ?? 'en';
const tr = (key: TKey, vars?: Record<string, string | number>) => translate(L(), key, vars);

const SCREEN_ROUTE: Record<Screen, string> = {
  index: '/',
  week: '/week',
  reminders: '/reminders',
  wellness: '/wellness',
  life: '/life',
  groceries: '/groceries',
  selfcare: '/selfcare',
  money: '/money',
  rules: '/rules',
  notes: '/notes',
  goals: '/goals',
  coaches: '/coaches',
  me: '/me',
  focus: '/focus',
  review: '/review',
};
const SCREEN_LABEL: Record<Screen, TKey> = {
  index: 'today',
  week: 'myWeek',
  reminders: 'reminders',
  wellness: 'wellness',
  life: 'life',
  groceries: 'groceries',
  selfcare: 'skinHair',
  money: 'money',
  rules: 'rules',
  notes: 'notebook',
  goals: 'goals',
  coaches: 'coaches',
  me: 'me',
  focus: 'focusTitle',
  review: 'reviewToday',
};

/** "a, b and c" in the user's language. */
export function joinList(items: string[], max = 5): string {
  const list = items.slice(0, max);
  if (list.length <= 1) return list.join('');
  return `${list.slice(0, -1).join(', ')} ${tr('jvAnd')} ${list[list.length - 1]}`;
}

function cur() {
  return useData.getState().data!.settings.currency || '$';
}
const money = (n: number) => fmtMoney(n, cur());

export function findTask(match: string): Task | undefined {
  const tasks = useData.getState().data!.tasks;
  const m = match.toLowerCase().trim();
  const open = tasks.filter((t) => !t.done);
  const words = m.split(/\s+/).filter((w) => w.length > 2);
  return (
    open.find((t) => t.title.toLowerCase() === m) ??
    open.find((t) => t.title.toLowerCase().includes(m)) ??
    open.find((t) => m.includes(t.title.toLowerCase())) ??
    (words.length ? open.find((t) => words.every((w) => t.title.toLowerCase().includes(w))) : undefined)
  );
}

// ---------- Spoken answers (offline) ----------
export function answerQuery(q: Extract<RouteResult, { kind: 'query' }>['q']): string {
  const d = useData.getState().data!;
  const today = todayKey();
  switch (q) {
    case 'time': {
      const now = new Date();
      return tr('jvTime', { time: now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) });
    }
    case 'help':
      return tr('jvHelp');
    case 'groceries': {
      const open = d.groceries.filter((g) => !g.done);
      return open.length ? tr('jvGroceries', { n: open.length, list: joinList(open.map((g) => g.name), 8) }) : tr('jvNoGroceries');
    }
    case 'money': {
      const s = summarizeMonth(d.money, monthKey());
      if (!s.income && !s.spent) return tr('jvMoneyNone');
      return s.left < 0 ? tr('jvMoneyOver', { s: money(-s.left) }) : tr('jvMoneyLeft', { s: money(s.left), sp: money(s.spent) });
    }
    case 'bills':
      return billsSentence(7) ?? tr('jvNoBills');
    case 'routine':
      return routineSentence();
    case 'rules': {
      if (!d.rules.length) return tr('jvNoRules');
      const kept = d.rulesLog[today] ?? [];
      const left = d.rules.filter((r) => !kept.includes(r.id));
      return left.length ? tr('jvRulesLeft', { list: joinList(left.map((r) => r.text), 4) }) : tr('jvRulesAll');
    }
    case 'overdue': {
      const n = d.tasks.filter((t) => !t.done && t.date && t.date < today).length;
      return n ? tr('jvOverdue', { n }) : tr('jvAllDone');
    }
    case 'tomorrow': {
      const k = addDaysKey(today, 1);
      const list = d.tasks.filter((t) => t.date === k && !t.done).sort(sortTasks);
      return list.length ? tr('jvTomorrow', { n: list.length, list: joinList(list.map((t) => (t.time ? `${t.title} ${t.time}` : t.title)), 5) }) : tr('jvTomorrowNone');
    }
    case 'next':
      return nextSentence();
    case 'today':
      return [tasksSentence(), nextSentence()].filter(Boolean).join(' ');
    case 'briefing':
    default:
      return buildBriefing();
  }
}

function tasksSentence(): string {
  const d = useData.getState().data!;
  const today = todayKey();
  const todays = d.tasks.filter((t) => t.date === today);
  const open = todays.filter((t) => !t.done);
  if (!todays.length) return tr('jvNoTasks');
  if (!open.length) return tr('jvAllDone');
  const top = open.filter((t) => t.mit).map((t) => t.title);
  return [open.length === 1 ? tr('jvOneTask') : tr('jvTasksToday', { n: open.length }), top.length ? tr('jvTop', { list: joinList(top, 3) }) : ''].filter(Boolean).join(' ');
}

function nextSentence(): string {
  const d = useData.getState().data!;
  const today = todayKey();
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const open = d.tasks.filter((t) => t.date === today && !t.done).sort(sortTasks);
  const timed = open.find((t) => t.time && Number(t.time.slice(0, 2)) * 60 + Number(t.time.slice(3)) >= nowMin - 15);
  if (timed) return tr('jvNextAt', { t: timed.title, time: timed.time! });
  const any = open.find((t) => t.mit) ?? open.find((t) => !t.time);
  return any ? tr('jvNextAny', { t: any.title }) : '';
}

function billsSentence(days: number): string | null {
  const d = useData.getState().data!;
  const month = monthKey();
  const todayD = new Date().getDate();
  const due = d.money.bills.filter((b) => !b.paid.includes(month) && b.dueDay >= todayD && b.dueDay <= todayD + days);
  if (!due.length) return null;
  return tr('jvBillsDue', { list: joinList(due.map((b) => `${b.name} ${money(b.amount)}`), 4) });
}

function routineSentence(): string {
  const d = useData.getState().data!;
  const day = d.selfcare.days[new Date().getDay()];
  const done = d.selfcare.log[todayKey()] ?? [];
  const steps = [...day.morning, ...day.night, ...day.hair];
  return tr('jvSkinToday', { label: day.label, a: steps.filter((s) => done.includes(s.id)).length, b: steps.length });
}

/** The full spoken briefing: greeting, tasks, next, overdue, bills, routine, groceries, money. */
export function buildBriefing(): string {
  const d = useData.getState().data!;
  const name = useAuth.getState().user?.name?.split(' ')[0] ?? '';
  const today = todayKey();
  const parts = [tr('jvGreeting', { g: tr(greetingKey()), name }).replace(/,\s*\./, '.'), tasksSentence(), nextSentence()];
  const overdue = d.tasks.filter((t) => !t.done && t.date && t.date < today).length;
  if (overdue) parts.push(tr('jvOverdue', { n: overdue }));
  const bills = billsSentence(3);
  if (bills) parts.push(bills);
  parts.push(routineSentence());
  const g = d.groceries.filter((x) => !x.done);
  if (g.length) parts.push(tr('jvGroceries', { n: g.length, list: joinList(g.map((x) => x.name), 4) }));
  const s = summarizeMonth(d.money, monthKey());
  if (s.income) parts.push(s.left < 0 ? tr('jvMoneyOver', { s: money(-s.left) }) : tr('jvMoneyLeft', { s: money(s.left), sp: money(s.spent) }));
  return parts.filter(Boolean).join(' ');
}

// ---------- Execute a routed command locally ----------
export function executeRouted(r: RouteResult): CommandResult {
  const st = useData.getState();
  switch (r.kind) {
    case 'stop':
      return { kind: r.kind, reply: tr('jvBye'), applied: [], stop: true };
    case 'navigate':
      return { kind: r.kind, reply: tr('jvOpening', { s: tr(SCREEN_LABEL[r.screen]) }), applied: [], route: SCREEN_ROUTE[r.screen] };
    case 'query':
      return { kind: r.kind, reply: answerQuery(r.q), applied: [] };
    case 'grocery': {
      const added = addGroceries(r.items);
      const names = (added.length ? added : r.items).map((g) => g.name);
      return { kind: r.kind, reply: tr('jvSavedTo', { place: tr('groceries') }), applied: [tr('routedGrocery', { s: names.join(', ') })] };
    }
    case 'expense': {
      addExpense({ amount: r.amount, cat: r.cat, note: r.note, date: todayKey() });
      const s = `${money(r.amount)}${r.note ? ` · ${r.note}` : ''}`;
      return { kind: r.kind, reply: `${tr('jvSavedTo', { place: tr('money') })} ${s}.`, applied: [tr('routedExpense', { s })] };
    }
    case 'bill': {
      upsertBill({ name: r.name, amount: r.amount, cat: r.cat, dueDay: r.dueDay });
      const s = `${r.name} · ${money(r.amount)} · ${tr('dueOn', { d: r.dueDay })}`;
      return { kind: r.kind, reply: `${tr('jvSavedTo', { place: tr('money') })} ${s}.`, applied: [tr('routedBill', { s })] };
    }
    case 'income': {
      const existing = st.data!.money.incomes.find((i) => i.name.toLowerCase() === r.name.toLowerCase());
      upsertIncome({ id: existing?.id, name: r.name, amount: r.amount });
      const s = `${r.name} · ${money(r.amount)}`;
      return { kind: r.kind, reply: `${tr('jvSavedTo', { place: tr('money') })} ${s}.`, applied: [tr('routedIncome', { s })] };
    }
    case 'note': {
      st.upsertNote({ title: r.title, body: r.body });
      return { kind: r.kind, reply: tr('jvSavedTo', { place: tr('notebook') }), applied: [tr('routedNote')] };
    }
    case 'rule': {
      addRule(r.text);
      return { kind: r.kind, reply: tr('jvSavedTo', { place: tr('rules') }), applied: [tr('routedRule', { s: r.text })] };
    }
    case 'log': {
      const today = todayKey();
      st.updateDay(today, (cur) => ({
        ...(r.waterMl ? { water: Math.max(0, (cur.water ?? 0) + r.waterMl) } : {}),
        ...(r.mood ? { mood: r.mood } : {}),
        ...(r.energy ? { energy: r.energy } : {}),
        ...(r.workout ? { workout: true } : {}),
        ...(r.steps ? { steps: r.steps } : {}),
      }));
      const bits = [
        r.waterMl ? `💧 +${r.waterMl} ml` : '',
        r.mood ? `🙂 ${r.mood}/5` : '',
        r.energy ? `⚡ ${r.energy}/5` : '',
        r.workout ? '🏋️ ✓' : '',
        r.steps ? `👟 ${r.steps}` : '',
      ].filter(Boolean);
      const spoken = [r.waterMl ? `${r.waterMl} ml` : '', r.mood ? `${r.mood}/5` : '', r.energy ? `${r.energy}/5` : '', r.steps ? `${r.steps}` : '', r.workout ? '✓' : '']
        .filter(Boolean)
        .join(', ');
      return { kind: r.kind, reply: tr('jvLogged', { s: spoken }), applied: [bits.join(' · ')] };
    }
    case 'focus': {
      const task = r.task ? findTask(r.task) : undefined;
      const minutes = r.minutes ?? st.data!.settings.pomodoro.focus;
      return { kind: r.kind, reply: tr('jvFocusStart', { n: minutes }), applied: [`🎯 ${minutes} min${task ? ` · ${task.title}` : ''}`], focus: { minutes, taskId: task?.id } };
    }
    case 'done': {
      const task = findTask(r.match);
      if (!task) return { kind: r.kind, reply: tr('jvNotFound', { t: r.match }), applied: [] };
      toggleTask(task.id);
      return { kind: r.kind, reply: tr('jvMarkedDone', { t: task.title }), applied: [`✅ ${task.title}`] };
    }
    case 'reminder': {
      const base = presetReminder(r.rkind);
      const rem = addReminder({
        ...base,
        mode: 'every',
        everyMin: r.everyMin,
        from: r.from ?? base.from,
        until: r.until ?? base.until,
        title: r.title,
      });
      const name = `${rem.emoji} ${rem.title || tr(`rk_${rem.kind}` as TKey)}`;
      const every = intervalLabel(rem.everyMin, tr('hoursShort'), tr('minutesShort'));
      ensurePermission().then((ok) => {
        if (ok) syncSystemNotifications();
      });
      return {
        kind: r.kind,
        reply: tr('jvReminderSet', { t: rem.title || tr(`rk_${rem.kind}` as TKey), n: every, a: rem.from, b: rem.until }),
        applied: [`🔔 ${name} · ${tr('everyN', { n: every })} · ${rem.from}–${rem.until}`],
      };
    }
    case 'routine': {
      const day = st.data!.selfcare.days[new Date().getDay()];
      const done = st.data!.selfcare.log[todayKey()] ?? [];
      for (const s of day[r.section]) if (!done.includes(s.id)) toggleStepDone(s.id);
      const label = tr(r.section === 'morning' ? 'morningSkin' : r.section === 'night' ? 'nightSkin' : 'hair');
      return { kind: r.kind, reply: tr('jvRoutineDone', { s: label }), applied: [`✨ ${label} ✓`] };
    }
    case 'task':
    default: {
      const text = (r as { text: string }).text;
      const parsed = parseQuickAdd(text);
      const task = createTask(parsed);
      const when = [task.date && task.date !== todayKey() ? task.date : '', task.time ?? ''].filter(Boolean).join(' · ');
      return {
        kind: 'task',
        reply: `${tr('jvDone')} ${task.title}${task.time ? `, ${task.time}` : ''}.`,
        applied: [`✅ ${task.title}${when ? ` · ${when}` : ''}${task.time && (task.remindBefore ?? -1) >= 0 ? ' 🔔' : ''}`],
      };
    }
  }
}

/** True when a sentence probably needs real reasoning (several requests, planning, advice). */
export function needsAI(text: string): boolean {
  const words = text.trim().split(/\s+/).length;
  return (
    words > 12 ||
    /\b(plan|organi[sz]e|suggest|advice|advise|help me|should i|why|how do i|how can i|ideas?|break (it )?down|motivate|summari[sz]e|compare|budget for|recipe|meal plan|schedule my|reschedule|move all|clear my)\b/i.test(text) ||
    /\b(and then|aur phir|y luego|et ensuite|und dann|e depois)\b/i.test(text) ||
    (text.match(/,/g)?.length ?? 0) >= 3
  );
}

/**
 * Main entry for the assistant. Clear, simple intents run locally (instant, offline).
 * Everything else goes to the AI when a key is set; without one it becomes a task.
 */
export async function runCommand(text: string, opts: { assistantName?: string; history?: { role: 'user' | 'assistant'; text: string }[] } = {}): Promise<CommandResult> {
  const input = text.trim();
  if (!input) return { kind: 'empty', reply: tr('jvDidntCatch'), applied: [] };
  const r = routeInput(input);
  const ai = await hasAI();
  const goAI = ai && ((r.confidence === 'low' && needsAI(input)) || (r.kind === 'query' && needsAI(input)));
  if (!goAI) return executeRouted(r);
  try {
    const name = opts.assistantName || 'Lumi';
    const res = await askCoach(
      'planner',
      [...(opts.history ?? []).slice(-6), { role: 'user', text: input }],
      `You are "${name}", the user's voice assistant (like JARVIS: calm, capable, a little witty). ` +
        'Your reply will be SPOKEN aloud: at most 2 short sentences, no lists, no emoji, no markdown. ' +
        'Do what they ask with actions; put everything in the right place (groceries → add_grocery, spending → add_expense, monthly bills → add_bill, personal rules → add_rule, notes → add_note, anything with a time → add_task with a reminder). ' +
        'Use "open" to show a screen when they ask to see something. Answer questions from the context.',
    );
    return { kind: 'ai', reply: res.reply || tr('jvDone'), applied: res.applied, focus: res.focus, route: res.route };
  } catch {
    return executeRouted(r);
  }
}
