import { getLanguage, translate, type TKey } from '../i18n';
import { useAuth } from '../store/auth';
import { uid, useData } from '../store/data';
import { chat, loadKey, parseJSON, type AIMessage } from './ai';
import { addDaysKey, fromKey, sleepHours, toKey, todayKey, weekKeys } from './date';
import { syncSystemNotifications } from './notifications';
import { createTask, editTask, toggleTask } from './tasks';
import { fmtMoney, monthKey, summarizeMonth } from './life';
import { addExpense, addGroceries, addRule, toggleBillPaid, toggleStepDone, upsertBill } from './lifeOps';
import type { CalendarKind, GoalArea, GroceryCat, MoneyCat, Repeat } from './types';

export type CoachId = 'planner' | 'sleep' | 'food' | 'fitness' | 'focus' | 'mind' | 'money' | 'stars';

export interface Coach {
  id: CoachId;
  emoji: string;
  name: TKey;
  desc: TKey;
  colors: [string, string];
  persona: string;
}

export const COACHES: Coach[] = [
  {
    id: 'planner',
    emoji: '🪐',
    name: 'coachPlanner',
    desc: 'coachPlannerDesc',
    colors: ['#b79cff', '#f3a6d0'],
    persona:
      'You are a warm, sharp life planner and executive-function coach. You turn vague intentions into concrete scheduled tasks with times, ' +
      'protect deep-work blocks in the user’s high-energy hours, keep each day realistic (max ~5-6 hours of planned work, add buffers — people underestimate durations by ~30%), ' +
      'and use if-then implementation intentions. You ask at most one clarifying question, and only when truly needed.',
  },
  {
    id: 'sleep',
    emoji: '🌙',
    name: 'coachSleep',
    desc: 'coachSleepDesc',
    colors: ['#8fa8ff', '#c7a6ff'],
    persona:
      'You are a gentle, evidence-based sleep coach (CBT-I principles: consistent wake time, wind-down routine, light exposure in the morning, caffeine cutoff ~8h before bed, no screens 30 min before bed). ' +
      'You are not a doctor; suggest seeing one for persistent insomnia or snoring/apnea signs.',
  },
  {
    id: 'food',
    emoji: '🥗',
    name: 'coachFood',
    desc: 'coachFoodDesc',
    colors: ['#7fd6b4', '#9fd0ff'],
    persona:
      'You are a practical, non-judgmental nutrition & hydration coach. Focus on simple swaps, protein and fibre, hydration and handling sugar cravings. ' +
      'Respect the user’s culture and cuisine (e.g. Indian, Spanish home food). Never prescribe extreme diets; you are not a dietitian.',
  },
  {
    id: 'fitness',
    emoji: '🏋️',
    name: 'coachFitness',
    desc: 'coachFitnessDesc',
    colors: ['#ffb38a', '#f59ac1'],
    persona:
      'You are an encouraging fitness coach. Suggest short, realistic workouts (home or gym) that fit the user’s schedule, progressive overload, step goals and recovery. ' +
      'Schedule workouts as tasks when asked. Always advise caution with pain or medical conditions.',
  },
  {
    id: 'focus',
    emoji: '🎯',
    name: 'coachFocus',
    desc: 'coachFocusDesc',
    colors: ['#ffd27a', '#ff9fb2'],
    persona:
      'You are a focus and anti-procrastination coach. Use: the 2-minute rule, breaking tasks into tiny first steps, time-boxing with Pomodoro, ' +
      'eat-the-frog, removing friction, and self-compassion (procrastination is emotion regulation, not laziness). Be direct and brief.',
  },
  {
    id: 'mind',
    emoji: '🫧',
    name: 'coachMind',
    desc: 'coachMindDesc',
    colors: ['#a1e3ff', '#d8b4ff'],
    persona:
      'You are a calm, compassionate wellbeing coach. Offer grounding exercises, reframing, gratitude and kind self-talk. Keep it short and soothing. ' +
      'You are not a therapist. If the user mentions self-harm or crisis, respond with care and urge them to contact local emergency services or a crisis helpline immediately.',
  },
  {
    id: 'money',
    emoji: '💸',
    name: 'coachMoney',
    desc: 'coachMoneyDesc',
    colors: ['#9ee6a8', '#f6d27a'],
    persona:
      'You are a friendly personal-finance coach: budgeting (50/30/20), emergency fund, saving goals, avoiding high-interest debt, simple index investing basics. ' +
      'No specific stock picks; you are not a licensed advisor.',
  },
  {
    id: 'stars',
    emoji: '✨',
    name: 'coachStars',
    desc: 'coachStarsDesc',
    colors: ['#8f7bff', '#e7a6ff'],
    persona:
      'You are a playful astrologer. Readings are for fun and reflection only — make them uplifting and tie them to the user’s real goals and today’s plan.',
  },
];

export const getCoach = (id: string) => COACHES.find((c) => c.id === id) ?? COACHES[0];

const ACTION_SPEC = `
Reply ONLY with a JSON object: {"reply": string, "actions": Action[]}.
"reply" is what you say to the user (markdown-free, friendly, concise; use short lines or "• " bullets).
"actions" (may be empty) are changes to apply in the planner. Only include actions the user asked for or clearly agreed to,
or that are the obvious intent (e.g. "remind me to..." => add_task with a reminder). Action types:
- {"type":"add_task","title":str,"date":"YYYY-MM-DD"|null,"time":"HH:MM"?,"durationMin":int?,"remindBefore":int? (minutes before; 0 = at time; omit = default),"repeat":"none|daily|weekdays|weekly|monthly"?,"important":bool?,"urgent":bool?,"mit":bool? (top-3 of the day),"calendar":"work|personal|family|health|study"?,"subtasks":[str]?,"ifThen":str? ("When X, I will Y"),"goal":str? (exact title of an existing goal)}
- {"type":"update_task","match":str (part of an existing task title),"date":"YYYY-MM-DD"?,"time":"HH:MM"?,"done":bool?,"mit":bool?}
- {"type":"add_note","title":str,"body":str}
- {"type":"add_goal","title":str,"why":str?,"area":"health|career|money|learning|relationships|mind|fun|other","targetDate":"YYYY-MM-DD"?,"milestones":[str]?,"metric":{"unit":str,"target":number}?}
- {"type":"add_habit","title":str,"emoji":str,"targetPerWeek":int,"cue":str? (if-then cue),"reminderTime":"HH:MM"?,"goal":str?}
- {"type":"log","waterMl":int? (to ADD),"mood":1-5?,"energy":1-5?,"sleepStart":"HH:MM"?,"sleepEnd":"HH:MM"?,"workout":bool?,"steps":int?,"sugarFree":bool?}
- {"type":"start_focus","minutes":int?,"task":str?}
- {"type":"add_grocery","items":[{"name":str,"qty":str?,"cat":"produce|dairy|meat|bakery|pantry|frozen|drinks|household|personal|other"?}]}
- {"type":"add_expense","amount":number,"cat":"groceries|rent|gas|bills|loans|fun|clothes|food|health|other","note":str?,"date":"YYYY-MM-DD"?}
- {"type":"add_bill","name":str,"amount":number,"dueDay":1-31,"cat":same as add_expense?}
- {"type":"add_rule","text":str,"emoji":str?}
- {"type":"open","screen":"today|week|groceries|selfcare|money|rules|notes|goals|coaches|me|focus|review"}
- {"type":"routine_done","section":"morning|night|hair"} (tick every skin/hair step of today's routine section)
- {"type":"bill_paid","match":str (part of a bill name)}
Resolve relative dates ("tomorrow", "kal", "mañana", "next Monday") against TODAY below. Use 24h times.
Never invent tasks the user didn't ask for, except when asked to plan/break down/suggest.`;

function buildContext(): string {
  const d = useData.getState().data!;
  const user = useAuth.getState().user;
  const today = todayKey();
  const now = new Date();
  const day = d.days[today] ?? {};
  const fmt = (t: (typeof d.tasks)[number]) =>
    `- ${t.done ? '[x]' : '[ ]'} ${t.title}${t.time ? ` @${t.time}` : ''}${t.durationMin ? ` (${t.durationMin}m)` : ''}${t.mit ? ' ★top3' : ''}${t.important ? ' !important' : ''}${t.urgent ? ' !urgent' : ''}${t.postponed ? ` (postponed ${t.postponed}x)` : ''}`;
  const todays = d.tasks.filter((t) => t.date === today);
  const overdue = d.tasks.filter((t) => !t.done && t.date && t.date < today);
  const upcoming = d.tasks.filter((t) => !t.done && t.date && t.date > today && t.date <= addDaysKey(today, 7));
  const inbox = d.tasks.filter((t) => !t.done && !t.date);
  const week = weekKeys(now, d.settings.weekStartsMonday);
  const sleepWeek = week.map((k) => sleepHours(d.days[k]?.sleepStart, d.days[k]?.sleepEnd)).filter((x): x is number => x != null);
  const lines = [
    `TODAY: ${today} (${now.toLocaleDateString('en-US', { weekday: 'long' })}), current time ${now.toTimeString().slice(0, 5)}.`,
    `User: ${user?.name ?? 'friend'}.`,
    `Today's log: mood ${day.mood ?? '-'}/5, energy ${day.energy ?? '-'}/5, water ${day.water ?? 0}/${d.settings.waterGoalMl}ml, sleep ${sleepHours(day.sleepStart, day.sleepEnd) ?? '-'}h (goal ${d.settings.sleepGoal.join('-')}h), workout ${day.workout ? 'yes' : 'no'}, steps ${day.steps ?? '-'}/${d.settings.stepsGoal}, focus ${day.focusMin ?? 0}min.`,
    sleepWeek.length ? `Avg sleep this week: ${(sleepWeek.reduce((a, b) => a + b, 0) / sleepWeek.length).toFixed(1)}h.` : '',
    `Sugar-free since: ${d.settings.sugarFreeSince ?? 'not tracking'}.`,
    `Today's tasks:\n${todays.map(fmt).join('\n') || '(none)'}`,
    overdue.length ? `Overdue:\n${overdue.slice(0, 15).map((t) => `${fmt(t)} (was ${t.date})`).join('\n')}` : '',
    upcoming.length ? `Next 7 days:\n${upcoming.slice(0, 25).map((t) => `${fmt(t)} on ${t.date}`).join('\n')}` : '',
    inbox.length ? `Inbox (unscheduled):\n${inbox.slice(0, 15).map(fmt).join('\n')}` : '',
    d.goals.length
      ? `Goals:\n${d.goals
          .filter((g) => !g.archived)
          .map((g) => `- ${g.title} [${g.area}]${g.why ? ` why: ${g.why}` : ''} milestones ${g.milestones.filter((m) => m.done).length}/${g.milestones.length}${g.metric ? ` metric ${g.metric.current}/${g.metric.target} ${g.metric.unit}` : ''}`)
          .join('\n')}`
      : 'Goals: (none yet)',
    d.habits.length
      ? `Habits:\n${d.habits.map((h) => `- ${h.emoji} ${h.title}: ${week.filter((k) => h.log.includes(k)).length}/${h.targetPerWeek} this week`).join('\n')}`
      : '',
    ...lifeContext(d, today),
  ];
  return lines.filter(Boolean).join('\n');
}

function lifeContext(d: NonNullable<ReturnType<typeof useData.getState>['data']>, today: string): string[] {
  const cur = d.settings.currency || '$';
  const open = d.groceries.filter((g) => !g.done);
  const routine = d.selfcare.days[new Date().getDay()];
  const done = d.selfcare.log[today] ?? [];
  const steps = [...routine.morning, ...routine.night, ...routine.hair];
  const m = summarizeMonth(d.money, monthKey());
  const month = monthKey();
  const kept = d.rulesLog[today] ?? [];
  return [
    open.length ? `Grocery list (to buy): ${open.map((g) => g.name + (g.qty ? ` (${g.qty})` : '')).join(', ')}` : 'Grocery list: empty',
    `Skin & hair today (${routine.label}): ${steps.filter((x) => done.includes(x.id)).length}/${steps.length} steps done.`,
    m.income || d.money.bills.length || m.expensesTotal
      ? `Money this month (currency ${cur}): income ${fmtMoney(m.income, cur)}, spent ${fmtMoney(m.spent, cur)} (bills ${fmtMoney(m.billsTotal, cur)}, other ${fmtMoney(m.expensesTotal, cur)}), left ${fmtMoney(m.left, cur)}. Top categories: ${m.byCat.slice(0, 4).map((c) => `${c.key} ${fmtMoney(c.amount, cur)}`).join(', ') || '-'}. Unpaid bills: ${d.money.bills.filter((b) => !b.paid.includes(month)).map((b) => `${b.name} ${fmtMoney(b.amount, cur)} due ${b.dueDay}`).join(', ') || 'none'}.`
      : 'Money: not tracking yet.',
    d.rules.length ? `Personal rules (kept today ${kept.length}/${d.rules.length}): ${d.rules.map((r) => r.text).join(' | ')}` : '',
  ];
}

const GROCERY_KEYS: GroceryCat[] = ['produce', 'dairy', 'meat', 'bakery', 'pantry', 'frozen', 'drinks', 'household', 'personal', 'other'];
const MONEY_KEYS: MoneyCat[] = ['groceries', 'rent', 'gas', 'bills', 'loans', 'fun', 'clothes', 'food', 'health', 'other'];

export async function getAIConfig() {
  const d = useData.getState().data!;
  const user = useAuth.getState().user!;
  const { provider, model } = d.settings.ai;
  const apiKey = provider === 'none' ? '' : await loadKey(user.id, provider);
  return { provider, model, apiKey };
}

export async function hasAI() {
  const c = await getAIConfig();
  return c.provider !== 'none' && !!c.apiKey;
}

export interface AssistantResult {
  reply: string;
  applied: string[];
  focus?: { minutes?: number; taskId?: string };
  route?: string;
}

type Action = Record<string, any> & { type: string };

function findTaskByTitle(match: string) {
  const d = useData.getState().data!;
  const m = match.toLowerCase();
  const open = d.tasks.filter((t) => !t.done);
  return open.find((t) => t.title.toLowerCase() === m) ?? open.find((t) => t.title.toLowerCase().includes(m)) ?? d.tasks.find((t) => t.title.toLowerCase().includes(m));
}

function findGoal(title?: string) {
  if (!title) return undefined;
  const g = useData.getState().data!.goals;
  const m = title.toLowerCase();
  return g.find((x) => x.title.toLowerCase() === m) ?? g.find((x) => x.title.toLowerCase().includes(m));
}

const isDate = (s: any) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && toKey(fromKey(s)) === s;
const isTime = (s: any) => typeof s === 'string' && /^([01]?\d|2[0-3]):[0-5]\d$/.test(s);
/** Finite number or undefined ("250ml" → 250). */
const num = (v: any): number | undefined => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : undefined;
};
const SCREENS: Record<string, string> = {
  today: '/', week: '/week', groceries: '/groceries', selfcare: '/selfcare', money: '/money', rules: '/rules',
  notes: '/notes', goals: '/goals', coaches: '/coaches', me: '/me', focus: '/focus', review: '/review', life: '/life',
};
const REPEATS: Repeat[] = ['none', 'daily', 'weekdays', 'weekly', 'monthly'];
const CALS: CalendarKind[] = ['work', 'personal', 'family', 'health', 'study'];
const AREAS: GoalArea[] = ['health', 'career', 'money', 'learning', 'relationships', 'mind', 'fun', 'other'];

export async function applyActions(actions: Action[]): Promise<Pick<AssistantResult, 'applied' | 'focus' | 'route'>> {
  const st = useData.getState();
  const lang = st.data!.settings.lang;
  const applied: string[] = [];
  let focus: AssistantResult['focus'];
  let route: string | undefined;
  let habitsChanged = false;
  const list: Action[] = Array.isArray(actions) ? actions.filter((a) => a && typeof a === 'object' && typeof a.type === 'string') : [];
  for (const a of list) {
    try {
      switch (a.type) {
        case 'add_task': {
          if (!a.title) break;
          const time = isTime(a.time) ? a.time.padStart(5, '0') : undefined;
          const t = createTask({
            title: String(a.title).slice(0, 200),
            date: a.date === null ? null : isDate(a.date) ? a.date : todayKey(),
            time,
            durationMin: num(a.durationMin) && num(a.durationMin)! > 0 ? Math.round(num(a.durationMin)!) : undefined,
            remindBefore: num(a.remindBefore) !== undefined && num(a.remindBefore)! >= 0 ? Math.round(num(a.remindBefore)!) : undefined,
            repeat: REPEATS.includes(a.repeat) ? a.repeat : 'none',
            important: !!a.important,
            urgent: !!a.urgent,
            mit: !!a.mit,
            calendar: CALS.includes(a.calendar) ? a.calendar : 'personal',
            subtasks: Array.isArray(a.subtasks) ? a.subtasks.map((s: string) => ({ id: uid(), title: String(s), done: false })) : [],
            ifThen: a.ifThen,
            goalId: findGoal(a.goal)?.id,
          });
          applied.push(`✅ ${t.title}${t.date && t.date !== todayKey() ? ` · ${t.date}` : ''}${t.time ? ` · ${t.time}` : ''}${t.time && (t.remindBefore ?? -1) >= 0 ? ' 🔔' : ''}`);
          break;
        }
        case 'update_task': {
          const t = a.match && findTaskByTitle(String(a.match));
          if (!t) break;
          const patch: Record<string, any> = {};
          if (isDate(a.date)) patch.date = a.date;
          if (isTime(a.time)) patch.time = a.time.padStart(5, '0');
          if (typeof a.mit === 'boolean') patch.mit = a.mit;
          if (Object.keys(patch).length) editTask(t.id, patch);
          // toggleTask also spawns the next occurrence of repeating tasks and cancels reminders
          if (typeof a.done === 'boolean' && a.done !== t.done) toggleTask(t.id);
          applied.push(`✏️ ${t.title}`);
          break;
        }
        case 'add_note': {
          const n = st.upsertNote({ title: String(a.title ?? '').slice(0, 120), body: String(a.body ?? '') });
          applied.push(`📝 ${n.title || translate(lang, 'newNote')}`);
          break;
        }
        case 'add_goal': {
          if (!a.title) break;
          const g = st.upsertGoal({
            title: String(a.title),
            why: a.why,
            area: AREAS.includes(a.area) ? a.area : 'other',
            targetDate: isDate(a.targetDate) ? a.targetDate : undefined,
            milestones: (a.milestones ?? []).map((m: string) => ({ id: uid(), title: String(m), done: false })),
            metric: a.metric?.target ? { unit: String(a.metric.unit ?? ''), target: Number(a.metric.target), current: 0 } : undefined,
          });
          applied.push(`🎯 ${g.title}`);
          break;
        }
        case 'add_habit': {
          if (!a.title) break;
          const h = st.upsertHabit({
            title: String(a.title),
            emoji: a.emoji || '✨',
            targetPerWeek: Math.min(7, Math.max(1, Number(a.targetPerWeek) || 7)),
            cue: a.cue,
            reminderTime: isTime(a.reminderTime) ? a.reminderTime.padStart(5, '0') : undefined,
            goalId: findGoal(a.goal)?.id,
          });
          habitsChanged = habitsChanged || !!h.reminderTime;
          applied.push(`${h.emoji} ${h.title}`);
          break;
        }
        case 'log': {
          const today = todayKey();
          st.updateDay(today, (cur) => ({
            ...(num(a.waterMl) ? { water: Math.max(0, (cur.water ?? 0) + num(a.waterMl)!) } : {}),
            ...(num(a.mood) ? { mood: Math.min(5, Math.max(1, Math.round(num(a.mood)!))) } : {}),
            ...(num(a.energy) ? { energy: Math.min(5, Math.max(1, Math.round(num(a.energy)!))) } : {}),
            ...(isTime(a.sleepStart) ? { sleepStart: a.sleepStart.padStart(5, '0') } : {}),
            ...(isTime(a.sleepEnd) ? { sleepEnd: a.sleepEnd.padStart(5, '0') } : {}),
            ...(typeof a.workout === 'boolean' ? { workout: a.workout } : {}),
            ...(num(a.steps) ? { steps: Math.max(0, Math.round(num(a.steps)!)) } : {}),
            ...(typeof a.sugarFree === 'boolean' ? { sugarFree: a.sugarFree } : {}),
          }));
          if (a.sugarFree === false) st.setSettings({ sugarFreeSince: addDaysKey(today, 1) });
          const parts: string[] = [];
          if (num(a.waterMl)) parts.push(`💧 +${num(a.waterMl)} ml`);
          if (a.mood) parts.push(`🙂 ${a.mood}/5`);
          if (a.energy) parts.push(`⚡ ${a.energy}/5`);
          if (a.sleepStart || a.sleepEnd) parts.push(`🌙 ${a.sleepStart ?? ''}–${a.sleepEnd ?? ''}`);
          if (typeof a.workout === 'boolean') parts.push(a.workout ? '🏋️ ✓' : '🏋️ ✗');
          if (a.steps) parts.push(`👟 ${a.steps}`);
          if (typeof a.sugarFree === 'boolean') parts.push(a.sugarFree ? '🍬 ✓' : '🍬 ✗');
          if (parts.length) applied.push(parts.join(' · '));
          break;
        }
        case 'add_grocery': {
          const items = (Array.isArray(a.items) ? a.items : a.name ? [a] : [])
            .filter((x: any) => x?.name)
            .map((x: any) => ({ name: String(x.name).slice(0, 80), qty: x.qty ? String(x.qty) : undefined, cat: GROCERY_KEYS.includes(x.cat) ? x.cat : undefined }));
          const added = addGroceries(items);
          if (added.length) applied.push(`🛒 ${added.map((g) => g.name).join(', ')}`);
          break;
        }
        case 'add_expense': {
          const amount = Number(a.amount);
          if (!(amount > 0)) break;
          addExpense({ amount, cat: MONEY_KEYS.includes(a.cat) ? a.cat : 'other', note: a.note ? String(a.note) : undefined, date: isDate(a.date) ? a.date : todayKey() });
          applied.push(`💳 ${fmtMoney(amount, st.data!.settings.currency || '$')}${a.note ? ` · ${a.note}` : ''}`);
          break;
        }
        case 'add_bill': {
          const amount = Number(a.amount);
          if (!a.name || !(amount > 0)) break;
          upsertBill({ name: String(a.name), amount, cat: MONEY_KEYS.includes(a.cat) ? a.cat : 'bills', dueDay: Math.min(31, Math.max(1, Number(a.dueDay) || 1)) });
          applied.push(`🧾 ${a.name} · ${fmtMoney(amount, st.data!.settings.currency || '$')}`);
          break;
        }
        case 'add_rule': {
          if (!a.text) break;
          addRule(String(a.text).slice(0, 160), a.emoji || '✦');
          applied.push(`📜 ${a.text}`);
          break;
        }
        case 'open': {
          const r = SCREENS[String(a.screen ?? '').toLowerCase()];
          if (r) route = r;
          break;
        }
        case 'routine_done': {
          const section = ['morning', 'night', 'hair'].includes(a.section) ? (a.section as 'morning' | 'night' | 'hair') : new Date().getHours() < 15 ? 'morning' : 'night';
          const d = useData.getState().data!;
          const done = d.selfcare.log[todayKey()] ?? [];
          for (const s of d.selfcare.days[new Date().getDay()][section]) if (!done.includes(s.id)) toggleStepDone(s.id);
          applied.push(`✨ ${translate(lang, section === 'morning' ? 'morningSkin' : section === 'night' ? 'nightSkin' : 'hair')} ✓`);
          break;
        }
        case 'bill_paid': {
          const m = String(a.match ?? '').toLowerCase();
          const b = m && useData.getState().data!.money.bills.find((x) => x.name.toLowerCase().includes(m));
          if (!b) break;
          const month = toKey(new Date()).slice(0, 7);
          if (!b.paid.includes(month)) toggleBillPaid(b.id, month);
          applied.push(`🧾 ${b.name} ✓`);
          break;
        }
        case 'start_focus': {
          const t = a.task ? findTaskByTitle(String(a.task)) : undefined;
          focus = { minutes: Number(a.minutes) || undefined, taskId: t?.id };
          applied.push(`🎯 ${translate(lang, 'focusTitle')}${t ? `: ${t.title}` : ''}`);
          break;
        }
      }
    } catch {
      // ignore a single malformed action, keep applying the rest
    }
  }
  if (habitsChanged) {
    syncSystemNotifications();
  }
  return { applied, focus, route };
}

/** Main entry: ask a coach (with full planner context) and apply returned actions. */
export async function askCoach(coachId: CoachId, history: AIMessage[], extraInstruction = ''): Promise<AssistantResult> {
  const cfg = await getAIConfig();
  const d = useData.getState().data!;
  const lang = getLanguage(d.settings.lang);
  const coach = getCoach(coachId);
  let birth = '';
  if (coachId === 'stars' && d.settings.birth) {
    birth = `Birth: ${d.settings.birth.date} ${d.settings.birth.time ?? ''} in ${d.settings.birth.city ?? 'unknown city'}.`;
  }
  const system = [
    coach.persona,
    `Always reply in ${lang.aiName}, even if the user writes in another language — unless they explicitly ask otherwise.`,
    'Be specific to the user’s data below. Keep replies short enough to read on a phone (under ~120 words unless asked for detail).',
    extraInstruction,
    ACTION_SPEC,
    '--- PLANNER CONTEXT ---',
    buildContext(),
    birth,
  ]
    .filter(Boolean)
    .join('\n\n');
  const raw = await chat(cfg, { system, messages: history.slice(-16), json: true });
  const parsed = parseJSON<{ reply?: string; actions?: Action[] }>(raw);
  if (!parsed) return { reply: raw.trim(), applied: [] };
  const { applied, focus, route } = await applyActions(parsed.actions ?? []);
  return { reply: String(parsed.reply ?? '').trim(), applied, focus, route };
}

// ---------- One-shot helpers used across screens ----------

export const PROMPTS = {
  brainDump: (text: string) =>
    `Here is my brain dump. Turn every actionable item into a task (add_task) with a sensible date/time if I mentioned one (else date null for inbox, or today if clearly for today). ` +
    `Non-actionable thoughts become one note (add_note). Don't ask questions. Brain dump:\n"""${text}"""`,
  planDay: () =>
    `Plan my day realistically from now on. Use update_task to give times to today's unscheduled tasks and to move overdue ones to today or later, ` +
    `mark at most 3 as mit (the most important ones), protect a deep-work block for the hardest task in the morning if energy allows, include short breaks, ` +
    `and don't overload (leave ~20% buffer). Reply with a short timeline summary.`,
  breakDown: (title: string) =>
    `Break the task "${title}" into 3-7 tiny concrete subtasks; the first must take under 5 minutes. Use update_task is NOT possible for subtasks, ` +
    `so reply ONLY with {"reply": "...", "actions": [], "subtasks": ["...", "..."]}.`,
  goalArchitect: (text: string) =>
    `These are my goals for the year:\n"""${text}"""\nFor each, create an add_goal with a clear SMART title, why, area, target date this year and 3-5 milestones (with metric when measurable). ` +
    `Then create 3-6 supporting add_habit actions (small daily/weekly habits with cue and reminderTime) and the first next-step add_task for today or tomorrow for the top goals. ` +
    `Reply with a short, motivating overview.`,
  noteToTasks: (title: string, body: string) =>
    `Extract every actionable item from this note into add_task actions (date null unless a date is mentioned). Note "${title}":\n"""${body}"""`,
  summarize: (title: string, body: string) => `Summarize this note in 3-5 bullets, then list key action items. No actions. Note "${title}":\n"""${body}"""`,
  dailyInsight: () =>
    `Give me a short end-of-day reflection: what went well, one pattern you notice (sleep/mood/energy/postponed tasks), and one tiny improvement for tomorrow. No actions.`,
  weeklyReview: () =>
    `Do my weekly review: wins, what slipped and why (look at postponed tasks), progress on goals and habits, and propose 3 priorities for next week as add_task with mit for the right days. Keep it encouraging.`,
  horoscope: (sign: string) =>
    `My sun sign is ${sign}. Give today's fun horoscope (love, work, energy, lucky color) in 4 short lines, tied to my actual plan for today. No actions.`,
};

export async function breakDownTask(title: string): Promise<string[]> {
  const cfg = await getAIConfig();
  const lang = getLanguage(useData.getState().data!.settings.lang);
  const raw = await chat(cfg, {
    system: `You are a productivity coach. Reply in ${lang.aiName}. Reply ONLY with JSON {"reply": string, "actions": [], "subtasks": string[]}.`,
    messages: [{ role: 'user', text: PROMPTS.breakDown(title) }],
    json: true,
  });
  const p = parseJSON<{ subtasks?: string[] }>(raw);
  return (p?.subtasks ?? []).map(String).filter(Boolean).slice(0, 10);
}
