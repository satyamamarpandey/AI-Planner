export type ID = string;
export type DayPart = 'morning' | 'afternoon' | 'evening' | 'anytime';
export type Repeat = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';
export type CalendarKind = 'work' | 'personal' | 'family' | 'health' | 'study';
export type Energy = 'low' | 'medium' | 'high';

export interface Subtask {
  id: ID;
  title: string;
  done: boolean;
}

export interface Task {
  id: ID;
  title: string;
  notes?: string;
  /** YYYY-MM-DD, or null for the inbox (unscheduled) */
  date: string | null;
  /** HH:MM, 24h */
  time?: string;
  durationMin?: number;
  part: DayPart;
  calendar: CalendarKind;
  /** Eisenhower matrix flags */
  important: boolean;
  urgent: boolean;
  /** "Eat the frog" / Most Important Task of the day */
  mit?: boolean;
  energy?: Energy;
  done: boolean;
  doneAt?: string;
  goalId?: ID;
  /** Minutes before the start time to remind. -1 = no reminder */
  remindBefore?: number;
  notifIds?: string[];
  repeat: Repeat;
  /** Day of month a monthly repeat is anchored to (so the 31st survives short months). */
  repeatDay?: number;
  tags: string[];
  subtasks: Subtask[];
  /** implementation intention: "If/When X, then I will Y" */
  ifThen?: string;
  createdAt: string;
  /** how many times it was moved to another day (procrastination signal) */
  postponed?: number;
}

export interface Note {
  id: ID;
  title: string;
  body: string;
  pinned: boolean;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Milestone {
  id: ID;
  title: string;
  done: boolean;
  due?: string;
}

export type GoalArea = 'health' | 'career' | 'money' | 'learning' | 'relationships' | 'mind' | 'fun' | 'other';

export interface Goal {
  id: ID;
  title: string;
  why?: string;
  area: GoalArea;
  targetDate?: string;
  milestones: Milestone[];
  /** measurable target, e.g. read 24 books */
  metric?: { unit: string; target: number; current: number };
  archived?: boolean;
  createdAt: string;
}

export interface Habit {
  id: ID;
  title: string;
  emoji: string;
  targetPerWeek: number;
  /** dates YYYY-MM-DD the habit was done */
  log: string[];
  reminderTime?: string;
  notifIds?: string[];
  cue?: string;
  goalId?: ID;
  createdAt: string;
}

export interface Supplement {
  id: ID;
  name: string;
  dose?: string;
  color: string;
}

export interface DayLog {
  mood?: number; // 1..5
  energy?: number; // 1..5
  sleepStart?: string; // HH:MM bed time (previous night)
  sleepEnd?: string; // HH:MM wake time
  water?: number; // ml
  workout?: boolean;
  steps?: number;
  sugarFree?: boolean;
  supplements?: ID[];
  focusMin?: number;
  gratitude?: string;
  reflection?: string;
  wins?: string;
  reviewed?: boolean;
  phoneAwayDone?: boolean;
}

export interface ChatMessage {
  id: ID;
  role: 'user' | 'assistant';
  text: string;
  at: string;
  actions?: string[]; // human readable summary of applied actions
}

export type AIProvider = 'none' | 'gemini' | 'openrouter';
export type ThemeMode = 'dark' | 'light' | 'pearl' | 'system';

export interface Settings {
  lang: string;
  theme: ThemeMode;
  ai: { provider: AIProvider; model: string };
  waterGoalMl: number;
  glassMl: number;
  bottleMl: number;
  sleepGoal: [number, number];
  workoutsPerWeek: number;
  stepsGoal: number;
  sugarFreeSince?: string;
  pomodoro: { focus: number; short: number; long: number; rounds: number };
  morningPlanTime: string;
  eveningReviewTime: string;
  waterReminders: boolean;
  dailyNudges: boolean;
  defaultRemindBefore: number;
  biometricLock: boolean;
  speakReplies: boolean;
  weekStartsMonday: boolean;
  haptics: boolean;
  habitOfWeekId?: ID;
  birth?: { date: string; time?: string; city?: string };
  currency: string;
  voice: VoiceSettings;
  smart: SmartReminders;
}

export type VoiceReminderMode = 'off' | 'always' | 'scheduled';
export interface VoiceSettings {
  /** What the assistant is called; the wake phrase is "Hey <name>". */
  assistantName: string;
  /** Read reminders aloud: never, always, or only inside the window below. */
  reminders: VoiceReminderMode;
  windowFrom: string;
  windowTo: string;
  /** Keep the conversation going after each reply until the user says stop. */
  handsFree: boolean;
  /** Listen for the wake phrase while the app is open on screen. */
  wakeWord: boolean;
  /** Daily spoken briefing notification. */
  briefing: boolean;
  briefingTime: string;
  rate: number;
}

export interface SmartReminders {
  bills: boolean;
  billTime: string;
  skinAM: boolean;
  skinAMTime: string;
  skinPM: boolean;
  skinPMTime: string;
  groceries: boolean;
  /** JS weekday 0 = Sunday */
  shoppingDay: number;
  shoppingTime: string;
  rules: boolean;
  rulesTime: string;
  products: boolean;
}

// ---------- Groceries ----------
export type GroceryCat = 'produce' | 'dairy' | 'meat' | 'bakery' | 'pantry' | 'frozen' | 'drinks' | 'household' | 'personal' | 'other';
export interface GroceryItem {
  id: ID;
  name: string;
  qty?: string;
  cat: GroceryCat;
  done: boolean;
  addedAt: string;
}

// ---------- Skin & hair ----------
export type RoutineSection = 'morning' | 'night' | 'hair';
export interface RoutineStep {
  id: ID;
  name: string;
  note?: string;
}
export interface RoutineDay {
  label: string;
  morning: RoutineStep[];
  night: RoutineStep[];
  hair: RoutineStep[];
}
export type ProductType = 'cleanser' | 'toner' | 'serum' | 'moisturizer' | 'spf' | 'treatment' | 'mask' | 'eye' | 'hair' | 'other';
export interface Product {
  id: ID;
  name: string;
  brand?: string;
  type: ProductType;
  notes?: string;
  openedOn?: string;
  useWithinMonths?: number;
}
export interface SelfCare {
  /** index = JS weekday (0 = Sunday) */
  days: RoutineDay[];
  /** date -> ticked step ids */
  log: Record<string, ID[]>;
  products: Product[];
}

// ---------- Money ----------
export type MoneyCat = 'groceries' | 'rent' | 'gas' | 'bills' | 'loans' | 'fun' | 'clothes' | 'food' | 'health' | 'other';
export interface Income {
  id: ID;
  name: string;
  amount: number;
}
export interface Bill {
  id: ID;
  name: string;
  amount: number;
  cat: MoneyCat;
  dueDay: number;
  /** months paid, YYYY-MM */
  paid: string[];
}
export interface Expense {
  id: ID;
  amount: number;
  cat: MoneyCat;
  note?: string;
  date: string;
}
export interface Money {
  incomes: Income[];
  bills: Bill[];
  expenses: Expense[];
}

// ---------- Rules ----------
export interface Rule {
  id: ID;
  text: string;
  emoji: string;
}

export interface FocusSession {
  id: ID;
  taskId?: ID;
  startedAt: string;
  minutes: number;
}

/** Repeating personal reminder: "drink water every 2 hours", "medicine at 9 and 21". */
export type ReminderKind = 'water' | 'stretch' | 'eyes' | 'medicine' | 'walk' | 'winddown' | 'custom';
export interface Reminder {
  id: ID;
  kind: ReminderKind;
  title: string;
  emoji: string;
  /** every: repeat through the day between `from` and `until`; times: at fixed times */
  mode: 'every' | 'times';
  everyMin: number;
  from: string;
  until: string;
  times: string[];
  /** JS weekdays (0 = Sunday). All 7 = every day. */
  days: number[];
  enabled: boolean;
  createdAt: string;
}

export interface AppData {
  version: number;
  tasks: Task[];
  notes: Note[];
  goals: Goal[];
  habits: Habit[];
  supplements: Supplement[];
  days: Record<string, DayLog>;
  chats: Record<string, ChatMessage[]>;
  focus: FocusSession[];
  settings: Settings;
  groceries: GroceryItem[];
  /** how often each item name was bought (for "Buy again") */
  groceryFreq: Record<string, number>;
  selfcare: SelfCare;
  money: Money;
  rules: Rule[];
  /** date -> rule ids kept */
  rulesLog: Record<string, ID[]>;
  reminders: Reminder[];
  /** ids of scheduled global notifications (morning plan, review, water) */
  systemNotifIds: string[];
}

export interface User {
  id: ID;
  name: string;
  email: string;
  salt: string;
  hash: string;
  createdAt: string;
}
