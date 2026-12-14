import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { migrate, useData } from '../store/data';
import { combine, pad, todayKey } from './date';
import type { AppData } from './types';

const stamp = () => todayKey();

async function shareText(filename: string, content: string, mimeType: string, UTI?: string) {
  if (Platform.OS === 'web') {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create();
  await file.write(content);
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device');
  await Sharing.shareAsync(file.uri, { mimeType, UTI, dialogTitle: filename });
}

/** Full backup. API keys are never included (they live in the secure keychain). */
export async function exportJSON() {
  const d = useData.getState().data!;
  const payload = { app: 'lumora', exportedAt: new Date().toISOString(), ...d };
  await shareText(`lumora-backup-${stamp()}.json`, JSON.stringify(payload, null, 2), 'application/json', 'public.json');
}

const csvCell = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function exportCSV() {
  const d = useData.getState().data!;
  const goals = new Map(d.goals.map((g) => [g.id, g.title]));
  const header = ['Title', 'Date', 'Time', 'Duration (min)', 'Done', 'Done at', 'Top 3', 'Important', 'Urgent', 'Calendar', 'Repeat', 'Tags', 'Goal', 'Subtasks', 'Notes', 'Postponed', 'Created'];
  const rows = d.tasks.map((t) =>
    [
      t.title,
      t.date ?? '',
      t.time ?? '',
      t.durationMin ?? '',
      t.done ? 'yes' : 'no',
      t.doneAt ?? '',
      t.mit ? 'yes' : '',
      t.important ? 'yes' : '',
      t.urgent ? 'yes' : '',
      t.calendar,
      t.repeat,
      t.tags.join(' '),
      t.goalId ? goals.get(t.goalId) ?? '' : '',
      t.subtasks.map((s) => `${s.done ? '[x]' : '[ ]'} ${s.title}`).join(' | '),
      t.notes ?? '',
      t.postponed ?? 0,
      t.createdAt,
    ]
      .map(csvCell)
      .join(','),
  );
  // BOM so Excel opens UTF-8 (Hindi, Bengali, emoji) correctly
  await shareText(`lumora-tasks-${stamp()}.csv`, '\uFEFF' + [header.join(','), ...rows].join('\r\n'), 'text/csv', 'public.comma-separated-values-text');
}

/** Money: every expense plus each bill (with the months it was paid) and income source. */
export async function exportMoneyCSV() {
  const { money, settings } = useData.getState().data!;
  const header = ['Kind', 'Date / due day', 'Name / note', 'Category', 'Amount', 'Currency', 'Paid months'];
  const rows = [
    ...[...money.expenses].sort((a, b) => a.date.localeCompare(b.date)).map((e) => ['expense', e.date, e.note ?? '', e.cat, e.amount, settings.currency, '']),
    ...money.bills.map((b) => ['bill', b.dueDay, b.name, b.cat, b.amount, settings.currency, b.paid.join(' ')]),
    ...money.incomes.map((i) => ['income', '', i.name, '', i.amount, settings.currency, '']),
  ].map((r) => r.map(csvCell).join(','));
  await shareText(`lumora-money-${stamp()}.csv`, '\uFEFF' + [header.join(','), ...rows].join('\r\n'), 'text/csv', 'public.comma-separated-values-text');
}

const icsDate = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
/** Floating local time (no Z): repeating events keep their wall-clock time across DST and time zones. */
const icsLocal = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
const icsEsc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n|\r/g, '\\n');
/** RFC 5545 §3.1: fold lines longer than 75 octets (UTF-8 safe — never split a character). */
function icsFold(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = '';
  let size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = '';
      size = 0;
    }
    cur += ch;
    size += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

export async function exportICS() {
  const d = useData.getState().data!;
  const rrule: Record<string, string> = {
    daily: 'FREQ=DAILY',
    weekdays: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',
    weekly: 'FREQ=WEEKLY',
    monthly: 'FREQ=MONTHLY',
  };
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Lumora//Planner//EN', 'CALSCALE:GREGORIAN'];
  for (const t of d.tasks) {
    if (!t.date || t.done) continue;
    lines.push('BEGIN:VEVENT', `UID:${t.id}@lumora`, `DTSTAMP:${icsDate(new Date())}`, `SUMMARY:${icsEsc(t.title)}`);
    if (t.time) {
      const start = combine(t.date, t.time);
      const end = new Date(start.getTime() + (t.durationMin ?? 30) * 60000);
      lines.push(`DTSTART:${icsLocal(start)}`, `DTEND:${icsLocal(end)}`);
      if ((t.remindBefore ?? -1) >= 0) {
        lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(t.title)}`, `TRIGGER:-PT${t.remindBefore}M`, 'END:VALARM');
      }
    } else {
      lines.push(`DTSTART;VALUE=DATE:${t.date.replace(/-/g, '')}`);
    }
    if (t.repeat !== 'none' && rrule[t.repeat]) {
      // Monthly on the 31st: let calendars clamp to the month's last day instead of skipping short months.
      const day = t.repeat === 'monthly' ? (t.repeatDay ?? Number(t.date.slice(8, 10))) : 0;
      lines.push(`RRULE:${rrule[t.repeat]}${day > 28 ? `;BYMONTHDAY=${Array.from({ length: day - 27 }, (_, i) => 28 + i).join(',')};BYSETPOS=-1` : ''}`);
    }
    if (t.notes) lines.push(`DESCRIPTION:${icsEsc(t.notes)}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  await shareText(`lumora-calendar-${stamp()}.ics`, lines.map(icsFold).join('\r\n') + '\r\n', 'text/calendar', 'public.calendar-event');
}

export async function exportMarkdown() {
  const d = useData.getState().data!;
  const out: string[] = [`# Lumora export — ${stamp()}`, ''];
  out.push('## Goals', '');
  for (const g of d.goals) {
    out.push(`### ${g.title}`, g.why ? `_${g.why}_` : '', g.targetDate ? `Target: ${g.targetDate}` : '');
    if (g.metric) out.push(`Progress: ${g.metric.current}/${g.metric.target} ${g.metric.unit}`);
    for (const m of g.milestones) out.push(`- [${m.done ? 'x' : ' '}] ${m.title}`);
    out.push('');
  }
  out.push('## Habits', '');
  for (const h of d.habits) out.push(`- ${h.emoji} ${h.title} — ${h.targetPerWeek}x/week, done ${h.log.length} times total`);
  out.push('', '## Notes', '');
  for (const n of d.notes) out.push(`### ${n.pinned ? '📌 ' : ''}${n.title || 'Untitled'}`, `_${n.updatedAt.slice(0, 10)}_`, '', n.body, '');
  if (d.rules.length) {
    out.push('## My rules', '');
    for (const r of d.rules) out.push(`- ${r.emoji} ${r.text}`);
    out.push('');
  }
  if (d.groceries.length) {
    out.push('## Grocery list', '');
    for (const g of d.groceries) out.push(`- [${g.done ? 'x' : ' '}] ${g.name}${g.qty ? ` (${g.qty})` : ''}`);
    out.push('');
  }
  out.push('## Skin & hair routine', '');
  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  d.selfcare.days.forEach((day, i) => {
    out.push(`### ${WD[i]} — ${day.label}`);
    for (const [label, list] of [['Morning', day.morning], ['Night', day.night], ['Hair', day.hair]] as const)
      if (list.length) out.push(`**${label}:** ${list.map((x) => x.name + (x.note ? ` (${x.note})` : '')).join(' → ')}`);
    out.push('');
  });
  if (d.selfcare.products.length) {
    out.push('**Products:**');
    for (const p of d.selfcare.products) out.push(`- ${p.name}${p.brand ? ` — ${p.brand}` : ''} (${p.type})${p.openedOn ? ` opened ${p.openedOn}` : ''}`);
    out.push('');
  }
  out.push('## Journal', '');
  for (const [day, log] of Object.entries(d.days).sort().reverse()) {
    if (!log.wins && !log.gratitude && !log.reflection) continue;
    out.push(`### ${day}`);
    if (log.wins) out.push(`**Wins:** ${log.wins}`);
    if (log.gratitude) out.push(`**Grateful for:** ${log.gratitude}`);
    if (log.reflection) out.push(`**Reflection:** ${log.reflection}`);
    out.push('');
  }
  await shareText(`lumora-notes-${stamp()}.md`, out.filter((l) => l !== undefined).join('\n'), 'text/markdown', 'net.daringfireball.markdown');
}

/** Pick a backup file. Returns the parsed data (not yet applied) or null if cancelled. */
export async function pickBackup(): Promise<AppData | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
  if (res.canceled) return null;
  const asset = res.assets[0];
  const text = Platform.OS === 'web' && asset.file ? await asset.file.text() : await new File(asset.uri).text();
  const raw = JSON.parse(text);
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.tasks) || !raw.settings) {
    throw new Error('This file is not a Lumora backup.');
  }
  delete raw.app;
  delete raw.exportedAt;
  return migrate(raw, raw.settings?.lang);
}
