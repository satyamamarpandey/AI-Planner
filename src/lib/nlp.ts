/**
 * Offline, multilingual quick-add parser. Works without any AI key.
 * "call mom tomorrow 6pm", "gym kal subah 7 baje roz", "dentista mañana a las 10 !",
 * "report friday 14:30 for 45 min #work", "पानी पीना हर दिन 9 बजे"
 */
import type { NewTask } from '../store/data';
import { addDays, fromKey, pad, partForTime, toKey } from './date';
import type { CalendarKind, Repeat } from './types';

const WEEKDAYS: Record<string, number> = {};
const add = (words: string[], day: number) => words.forEach((w) => (WEEKDAYS[w] = day));
add(['sunday', 'sun', 'domingo', 'dimanche', 'sonntag', 'ravivar', 'itwar', 'रविवार', 'রবিবার', 'minggu'], 0);
add(['monday', 'mon', 'lunes', 'lundi', 'montag', 'somvar', 'segunda', 'सोमवार', 'সোমবার', 'senin'], 1);
add(['tuesday', 'tue', 'tues', 'martes', 'mardi', 'dienstag', 'mangalvar', 'terça', 'terca', 'मंगलवार', 'মঙ্গলবার', 'selasa'], 2);
add(['wednesday', 'wed', 'miércoles', 'miercoles', 'mercredi', 'mittwoch', 'budhvar', 'quarta', 'बुधवार', 'বুধবার', 'rabu'], 3);
add(['thursday', 'thu', 'thur', 'thurs', 'jueves', 'jeudi', 'donnerstag', 'guruvar', 'quinta', 'गुरुवार', 'বৃহস্পতিবার', 'kamis'], 4);
add(['friday', 'fri', 'viernes', 'vendredi', 'freitag', 'shukravar', 'sexta', 'शुक्रवार', 'শুক্রবার', 'jumat'], 5);
add(['saturday', 'sat', 'sábado', 'sabado', 'samedi', 'samstag', 'shanivar', 'शनिवार', 'শনিবার', 'sabtu'], 6);

const TODAY = ['today', 'tonight', 'aaj', 'aj', 'आज', 'hoy', "aujourd'hui", 'heute', 'hoje', 'আজ', 'hari ini', 'இன்று'];
const TOMORROW = ['tomorrow', 'tmrw', 'tmr', 'kal', 'कल', 'mañana', 'manana', 'demain', 'morgen', 'amanhã', 'amanha', 'আগামীকাল', 'besok', 'நாளை'];
const DAY_AFTER = ['day after tomorrow', 'parso', 'परसों', 'pasado mañana', 'après-demain', 'übermorgen', 'depois de amanhã', 'lusa'];
const NEXT_WEEK = ['next week', 'agle hafte', 'अगले हफ्ते', 'la próxima semana', 'próxima semana', 'la semaine prochaine', 'nächste woche', 'minggu depan'];

const REPEATS: [Repeat, string[]][] = [
  ['weekdays', ['every weekday', 'weekdays', 'on weekdays', 'entre semana', 'en semaine', 'werktags', 'dias úteis']],
  ['daily', ['every day', 'everyday', 'daily', 'each day', 'roz', 'rozana', 'har din', 'हर दिन', 'रोज़', 'रोज', 'todos los días', 'cada día', 'tous les jours', 'täglich', 'todo dia', 'todos os dias', 'setiap hari', 'প্রতিদিন']],
  ['weekly', ['every week', 'weekly', 'har hafte', 'हर हफ्ते', 'cada semana', 'semanal', 'chaque semaine', 'wöchentlich', 'toda semana', 'setiap minggu']],
  ['monthly', ['every month', 'monthly', 'har mahine', 'हर महीने', 'cada mes', 'mensual', 'chaque mois', 'monatlich', 'todo mês', 'setiap bulan']],
];

const CALENDARS: [CalendarKind, RegExp][] = [
  ['work', /\b(meeting|call with|client|report|email|deadline|office|standup|presentation|reunión|réunion|besprechung|reunião)\b/i],
  ['health', /\b(gym|run|workout|yoga|walk|doctor|dentist|dentista|médico|medico|meditat|stretch|swim|jog|vitamin)\b/i],
  ['family', /\b(mom|mum|dad|mother|father|kids|family|wife|husband|mummy|papa|mamá|maman|mutter|família|familia)\b/i],
  ['study', /\b(study|exam|homework|course|lecture|read|padhai|estudiar|étudier|lernen|estudar)\b/i],
];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function findPhrase(text: string, phrases: string[]): string | null {
  for (const p of [...phrases].sort((a, b) => b.length - a.length)) {
    const re = new RegExp(`(^|[\\s,.;])${escapeRe(p)}(?=$|[\\s,.;!?])`, 'i');
    const m = re.exec(text);
    if (m) return m[0];
  }
  return null;
}

export function parseQuickAdd(input: string, now = new Date()): NewTask {
  let text = ` ${input.trim()} `;
  const strip = (s: string) => {
    text = text.replace(s, ' ');
  };
  let date: string | null | undefined;
  let time: string | undefined;
  let durationMin: number | undefined;
  let repeat: Repeat = 'none';
  let remindBefore: number | undefined;
  let important = false;
  let urgent = false;
  let mit = false;
  const tags: string[] = [];

  // tags
  text = text.replace(/#([\p{L}\p{N}_-]+)/gu, (_, tag) => {
    tags.push(tag.toLowerCase());
    return ' ';
  });
  // priority markers
  if (/!!!/.test(text)) {
    mit = true;
    important = true;
    urgent = true;
  } else if (/!!/.test(text)) {
    important = true;
    urgent = true;
  } else if (/(^|\s)!(\s|$)/.test(text)) important = true;
  text = text.replace(/!+/g, ' ');
  if (/\b(urgent|asap|zaroori|urgente|dringend)\b/i.test(text)) {
    urgent = true;
    text = text.replace(/\b(urgent|asap|zaroori|urgente|dringend)\b/i, ' ');
  }

  // reminders: "remind me", "yaad dilana", "recuérdame"
  const remindRe = /\b(remind me( to)?|reminder|yaad dila(na|do)?|recu[eé]rdame|rappelle-moi|erinnere mich|me lembre)\b/i;
  if (remindRe.test(text)) {
    remindBefore = 0;
    text = text.replace(remindRe, ' ');
  }

  // repeat
  for (const [r, words] of REPEATS) {
    const p = findPhrase(text, words);
    if (p) {
      repeat = r;
      strip(p);
      break;
    }
  }

  // duration "for 30 min", "1h", "2 hours", "30 minute"
  const durRe = /\b(?:for\s+)?(\d+(?:[.,]\d+)?)\s*(h|hr|hrs|hour|hours|ghanta|ghante|horas?|heures?|stunden?|jam|m|min|mins|minutes?|minuto?s?|minuten)\b/i;
  const dm = durRe.exec(text);
  const atBefore = dm ? /(?:\bat|à|\bum|às|a las|@)\s*$/i.test(text.slice(0, dm.index + (dm[0].length - dm[0].trimStart().length))) : false;
  if (dm && !atBefore && !/\d\s*(am|pm)/i.test(dm[0])) {
    const n = parseFloat(dm[1].replace(',', '.'));
    durationMin = /^(h|hr|hrs|hour|hours|ghanta|ghante|hora|horas|heure|heures|stunde|stunden|jam)$/i.test(dm[2]) ? Math.round(n * 60) : Math.round(n);
    strip(dm[0]);
  }

  // dates
  const dayAfter = findPhrase(text, DAY_AFTER);
  if (dayAfter) {
    date = toKey(addDays(now, 2));
    strip(dayAfter);
  }
  const nextWeek = !date && findPhrase(text, NEXT_WEEK);
  if (nextWeek) {
    const d = addDays(now, ((8 - now.getDay()) % 7) || 7);
    date = toKey(d);
    strip(nextWeek);
  }
  const tom = !date && findPhrase(text, TOMORROW);
  if (tom) {
    date = toKey(addDays(now, 1));
    strip(tom);
  }
  const tod = !date && findPhrase(text, TODAY);
  if (tod) {
    date = toKey(now);
    strip(tod);
    if (/tonight/i.test(tod) && !time) time = '20:00';
  }
  if (!date) {
    const wd = findPhrase(text, Object.keys(WEEKDAYS));
    if (wd) {
      const target = WEEKDAYS[wd.trim().toLowerCase()];
      if (target !== undefined) {
        let diff = (target - now.getDay() + 7) % 7;
        if (diff === 0) diff = 7;
        date = toKey(addDays(now, diff));
        strip(wd);
        text = text.replace(/\b(on|next|el|le|am|on the)\s+$/i, ' ');
      }
    }
  }
  // explicit dates: 25/12, 12-25, 2026-12-25
  const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(text);
  const realDate = (k: string) => toKey(fromKey(k)) === k; // rejects 31/02, 2026-13-40 …
  if (!date && iso && realDate(iso[0])) {
    date = `${iso[1]}-${iso[2]}-${iso[3]}`;
    strip(iso[0]);
  }
  // "25/12", "25.12.2026" — but not decimals like "2.5 kg" or "1.5 hours"
  const dmyRaw = !date && /\b(\d{1,2})([/.])(\d{1,2})(?:\2(\d{2,4}))?\b(?![.,]\d|\s*(?:kg|g|gm|l|ltr|ml|km|lbs?|%|x|h|hrs?|hours?|min|k)\b)/i.exec(text);
  const dmy = dmyRaw && (dmyRaw[2] === '/' || dmyRaw[4] || (dmyRaw[1].length === 2 && dmyRaw[3].length === 2)) ? [dmyRaw[0], dmyRaw[1], dmyRaw[3], dmyRaw[4]] : null;
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    let year = dmy[3] ? Number(dmy[3]) : now.getFullYear();
    if (year < 100) year += 2000;
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      let k = `${year}-${pad(month)}-${pad(day)}`;
      if (!dmy[3] && k < toKey(now)) k = `${year + 1}-${pad(month)}-${pad(day)}`;
      if (realDate(k)) {
        date = k;
        strip(dmy[0]);
      }
    }
  }

  // times: 6pm, 6:30 pm, 18:30, "at 7", "7 baje", "a las 10", "à 14h", "um 9"
  const hinglishPart = /\b(subah|savere|dopahar|shaam|sham|raat)\b/i.exec(text);
  // "tonight at 9", "9 in the evening", "a las 9 de la noche", "um 8 abends" → PM
  const eveningHint = /\b(tonight|this evening|in the evening|at night|evening|night|de la tarde|de la noche|du soir|abends|da tarde|da noite|malam|sore)\b/i.test(input);
  const morningHint = /\b(this morning|in the morning|morning|de la mañana|du matin|morgens|da manhã|pagi)\b/i.test(input);
  const tm =
    /(?:\b(?:at|a las|um|às|jam|pukul)\s*|à\s*|@\s*|\s)(\d{1,2})(?:[:.h](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.|baje|बजे|uhr|h)(?=$|[\s,.;!?])/i.exec(text) ??
    /\b(?:at|@|a las|à|um|às|pukul)\s+(\d{1,2})(?:[:.](\d{2}))?\b/i.exec(text) ??
    /\b(\d{1,2}):(\d{2})\b/.exec(text);
  if (tm) {
    let h = Number(tm[1]);
    const m = Number(tm[2] ?? 0);
    const suf = (tm[3] ?? '').toLowerCase().replace(/\./g, '');
    if (suf === 'pm' && h < 12) h += 12;
    if (suf === 'am' && h === 12) h = 0;
    const noMeridiem = suf === 'baje' || suf === 'बजे' || suf === 'uhr' || suf === 'h' || !suf;
    if (noMeridiem && hinglishPart) {
      const p = hinglishPart[1].toLowerCase();
      if (p === 'raat') {
        // raat 9 → 21:00, raat 12 → 00:00, raat 2 → 02:00 (small hours)
        if (h === 12) h = 0;
        else if (h >= 5 && h < 12) h += 12;
      } else if (p === 'shaam' || p === 'sham') {
        if (h < 12) h += 12;
      } else if (p === 'dopahar') {
        if (h >= 1 && h <= 5) h += 12; // dopahar 2 → 14:00, dopahar 12 → 12:00
      }
    } else if (noMeridiem && eveningHint && h >= 1 && h < 12) {
      h += 12;
    } else if (noMeridiem && morningHint) {
      if (h === 12) h = 0;
    } else if ((suf === 'baje' || suf === 'बजे' || !suf) && h >= 1 && h <= 6 && !tm[0].includes(':')) {
      h += 12; // "at 5" → 17:00 is the common intent
    }
    if (h <= 23 && m <= 59) {
      time = `${pad(h)}:${pad(m)}`;
      strip(tm[0]);
    }
  }
  if (hinglishPart) {
    if (!time) time = { subah: '08:00', savere: '07:00', dopahar: '13:00', shaam: '18:00', sham: '18:00', raat: '21:00' }[hinglishPart[1].toLowerCase()];
    text = text.replace(hinglishPart[0], ' ');
  }
  if (!time) {
    const enPart = /\b(this morning|in the morning|this afternoon|in the afternoon|this evening|in the evening)\b/i.exec(text);
    if (enPart) {
      time = /morning/i.test(enPart[0]) ? '09:00' : /afternoon/i.test(enPart[0]) ? '14:00' : '18:00';
      strip(enPart[0]);
    }
  }

  if (time && date === undefined) {
    // time without date: today if still ahead, otherwise tomorrow
    const [h, m] = time.split(':').map(Number);
    const cand = new Date(now);
    cand.setHours(h, m, 0, 0);
    date = toKey(cand.getTime() > now.getTime() ? now : addDays(now, 1));
  }

  let title = text
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;])/g, '$1')
    .replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, '')
    .replace(/\b(on|at|by|for)$/i, '')
    .trim();
  if (!title) title = input.trim();
  title = title.charAt(0).toUpperCase() + title.slice(1);

  const calendar = CALENDARS.find(([, re]) => re.test(input))?.[0] ?? (tags.includes('work') ? 'work' : 'personal');

  return {
    title,
    date: date === undefined ? toKey(now) : date,
    time,
    durationMin,
    part: partForTime(time),
    repeat,
    remindBefore: remindBefore ?? (time ? undefined : -1),
    important,
    urgent,
    mit,
    tags,
    calendar,
  };
}

/** Split a brain dump into separate items (lines, bullets, "and then", commas with verbs). */
export function splitBrainDump(text: string): string[] {
  return text
    .split(/\n|•|;|(?:^|\s)-\s|\d+\.\s|\band then\b|\baur phir\b|\by luego\b/i)
    .map((s) => s.replace(/^[\s\-*•\d.)]+/, '').trim())
    .filter((s) => s.length > 1);
}
