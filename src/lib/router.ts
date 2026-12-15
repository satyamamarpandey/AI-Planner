/**
 * Smart router: decides where a typed or spoken sentence belongs, offline and in many languages.
 *
 *   "add milk and 6 eggs to my grocery list"  → grocery
 *   "spent 450 on dinner" / "200 ka petrol"    → expense (category guessed)
 *   "wifi bill 799 due on the 7th"             → bill
 *   "note: door code is 4512"                  → note
 *   "new rule: no phone in bed"                → rule
 *   "drank 500 ml water", "mood 4"             → log
 *   "start a 25 minute focus"                  → focus
 *   "mark call mom as done"                    → done
 *   "night skincare done"                      → routine
 *   "what's my day?", "how much money is left" → query
 *   "open money"                               → navigate
 *   anything else                              → task (parsed by parseQuickAdd)
 *
 * `confidence: 'low'` means it fell through to the default; callers may ask the AI instead.
 */
import { guessGroceryCat, parseGroceryInput } from './life';
import type { GroceryCat, MoneyCat, ReminderKind, RoutineSection } from './types';

export type QueryKind = 'briefing' | 'today' | 'tomorrow' | 'next' | 'overdue' | 'groceries' | 'money' | 'bills' | 'routine' | 'rules' | 'time' | 'help';
export type Screen = 'index' | 'week' | 'reminders' | 'wellness' | 'life' | 'groceries' | 'selfcare' | 'money' | 'rules' | 'notes' | 'goals' | 'coaches' | 'me' | 'focus' | 'review';

export type Routed =
  | { kind: 'task'; text: string }
  | { kind: 'grocery'; items: { name: string; qty?: string; cat: GroceryCat }[] }
  | { kind: 'expense'; amount: number; cat: MoneyCat; note?: string }
  | { kind: 'bill'; name: string; amount: number; dueDay: number; cat: MoneyCat }
  | { kind: 'income'; name: string; amount: number }
  | { kind: 'note'; title: string; body: string }
  | { kind: 'rule'; text: string }
  | { kind: 'log'; waterMl?: number; mood?: number; energy?: number; workout?: boolean; steps?: number }
  | { kind: 'focus'; minutes?: number; task?: string }
  | { kind: 'done'; match: string }
  | { kind: 'reminder'; rkind: ReminderKind; title: string; everyMin: number; from?: string; until?: string }
  | { kind: 'routine'; section: RoutineSection }
  | { kind: 'query'; q: QueryKind }
  | { kind: 'navigate'; screen: Screen }
  | { kind: 'stop' };

export type RouteResult = Routed & { confidence: 'high' | 'low' };

const hi = <T extends Routed>(r: T): RouteResult => ({ ...r, confidence: 'high' });

/** Unicode-aware "word" test: (start|space|punct) + phrase + (end|space|punct). */
function word(src: string) {
  return new RegExp(`(?:^|[\\s,.;:!?¿¡'"(])(?:${src})(?=$|[\\s,.;:!?'")])`, 'i');
}

// ---------- numbers ----------
const NUM = String.raw`(?:[₹$€£¥]|rs\.?|inr|usd|eur|r\$|rp)?\s?(\d[\d,]*(?:\.\d+)?)\s?(k|K|lakh|lac|thousand|hazaar|hazar|mil)?(?![a-z])\s?(?:₹|\$|€|£|rs|rupees?|rupaye|rupay|dollars?|bucks|euros?|reais|pesos)?`;

function parseAmount(text: string): { amount: number; raw: string } | null {
  const re = new RegExp(NUM, 'i');
  const m = re.exec(text);
  if (!m) return null;
  let n = Number(m[1].replace(/,/g, ''));
  const mult = (m[2] || '').toLowerCase();
  if (mult === 'k' || mult === 'thousand' || mult === 'hazaar' || mult === 'hazar' || mult === 'mil') n *= 1000;
  if (mult === 'lakh' || mult === 'lac') n *= 100000;
  if (!(n > 0)) return null;
  return { amount: n, raw: m[0] };
}

function dueDayOf(text: string): number | null {
  const m =
    /(?:^|\s)(?:on|by|due|the|día|dia|le|am|tarikh|tareekh|tarik|tanggal)\s+(?:the\s+)?(\d{1,2})(?!\d)(?:st|nd|rd|th|er|º|°|\.)?/i.exec(text) ??
    /\b(\d{1,2})(?:st|nd|rd|th)\b/i.exec(text) ??
    /(\d{1,2})\s*(?:tarikh|tareekh|tarik|तारीख)/i.exec(text);
  if (!m) return null;
  const d = Number(m[1]);
  return d >= 1 && d <= 31 ? d : null;
}

// ---------- money categories ----------
const MONEY_WORDS: [MoneyCat, RegExp][] = [
  ['rent', /\b(rent|kiraya|kiraaya|alquiler|loyer|miete|aluguel|sewa)\b/i],
  ['loans', /\b(emi|loan|credit card|mortgage|installment|instalment|préstamo|prestamo|crédit|kredit|empréstimo|cicilan)\b/i],
  ['bills', /\b(bill|bills|subscription|netflix|spotify|prime|hotstar|youtube premium|icloud|phone|mobile|recharge|wifi|wi-fi|internet|broadband|electricity|bijli|light bill|water bill|gas bill|insurance|factura|facture|rechnung|conta|tagihan|listrik)\b/i],
  ['gas', /\b(fuel|petrol|diesel|gas station|uber|ola|lyft|taxi|cab|metro|bus|train|auto|rickshaw|parking|toll|gasolina|essence|benzin|combustível|bensin|transport)\b/i],
  ['groceries', /\b(grocer(y|ies)|supermarket|vegetables|sabzi|kirana|mercado|supermercado|courses|einkauf|lebensmittel|feira|belanja|dmart|bigbasket|blinkit|zepto|instamart)\b/i],
  ['food', /\b(dinner|lunch|breakfast|brunch|restaurant|cafe|café|coffee|chai|tea|zomato|swiggy|doordash|ubereats|pizza|burger|takeaway|takeout|food|khana|snacks?|cena|comida|almuerzo|dîner|déjeuner|essen|jantar|almoço|makan)\b/i],
  ['fun', /\b(movie|movies|cinema|film|concert|party|game|games|gaming|bar|drinks|club|trip|vacation|holiday|outing|cine|fiesta|ciné|soirée|kino|feier|festa|jalan)\b/i],
  ['clothes', /\b(clothes|clothing|shirt|t-shirt|jeans|shoes|sneakers|dress|kurta|saree|sari|jacket|kapde|kapda|ropa|zapatos|vêtements|chaussures|kleidung|schuhe|roupa|sapatos|baju)\b/i],
  ['health', /\b(doctor|medicine|medicines|pharmacy|chemist|hospital|dentist|gym|therapy|vitamins?|dawai|dawa|médico|medicina|farmacia|médecin|pharmacie|arzt|apotheke|farmácia|dokter|obat)\b/i],
];
export function guessMoneyCat(text: string): MoneyCat {
  return MONEY_WORDS.find(([, re]) => re.test(text))?.[0] ?? 'other';
}

// ---------- patterns ----------
const STOP = /^(stop|cancel|that'?s (all|it)|thanks?( you)?|thank you|bye|goodbye|never ?mind|no thanks|bas|bas karo|ruko|theek hai bas|shukriya|dhanyavaad|gracias|adiós|adios|para|merci|au revoir|arrête|danke|tschüss|stopp|obrigad[oa]|tchau|terima kasih|sudah)[.!]?$/i;

const NAV: [Screen, RegExp][] = [
  ['reminders', /(reminders?|alarms?|recordatorios?|rappels?|erinnerungen|lembretes?|pengingat)/i],
  ['wellness', /(wellness|water|sleep|health|bienestar|bien-être|gesundheit|bem-estar|kesehatan)/i],
  ['groceries', /(grocer(y|ies)|shopping( list)?|lista de (la )?compra|liste de courses|einkaufsliste|lista de compras|belanja)/i],
  ['money', /(money|budget|finances?|expenses?|spending|paisa|paise|hisaab|dinero|gastos|argent|dépenses|geld|ausgaben|dinheiro|keuangan)/i],
  ['selfcare', /(skin|skincare|hair|routine|rutina|peau|haut|pele|kulit)/i],
  ['rules', /(rules?|niyam|reglas?|règles?|regeln?|regras?|aturan)/i],
  ['notes', /(notes?|notebook|notas?|notizen|catatan)/i],
  ['goals', /(goals?|objetivos?|objectifs?|ziele|metas?|tujuan|lakshya)/i],
  ['week', /(week|calendar|calendario|calendrier|kalender|semana|semaine|woche|hafta)/i],
  ['coaches', /(coach(es)?)/i],
  ['focus', /(focus|pomodoro|timer)/i],
  ['review', /(review|shutdown|journal|reflection)/i],
  ['me', /(settings|profile|me|ajustes|réglages|einstellungen|configurações|pengaturan)/i],
  ['index', /(today|home|aaj|hoy|aujourd'hui|heute|hoje|hari ini)/i],
  ['life', /(life)/i],
];
const NAV_VERB = /^(open|go to|goto|show( me)?|take me to|switch to|kholo|khol do|dikhao|abre|abrir|ir a|muestra|ouvre|ouvrir|va à|öffne|zeige?|abra|mostra|buka|tampilkan)\s+(my |the |mi |mis |ma |mes |meine? |o |a |os |as )?/i;

const QUESTION = /(\?$|(^|\s)(kya|kitna|kitne|kitni|kab|kaun)\s.*\b(hai|hain|he|tha|hoga|bacha|bache|baki|baaki)$|^(what|what's|whats|how|when|which|who|do i|did i|have i|am i|is there|are there|tell me|give me|read|brief|kya|kitna|kitne|kitni|kab|kaun|bata|batao|qué|que|cuánto|cuanto|cuándo|cuando|dime|quoi|qu'est|combien|quand|dis-moi|was|wie|wann|sag mir|o que|quanto|quando|apa|berapa|kapan)\b)/i;
const ADD_VERB = /^(add|put|create|make|schedule|set|remind|book|plan|jodo|daalo|dalo|banao|añade|agrega|pon|crea|ajoute|mets|crée|füge|erstelle|adicione|coloque|crie|tambah|buat)\b/i;

const QUERIES: [QueryKind, RegExp][] = [
  ['help', /(what can you do|help|kya kar sakte|qué puedes|que peux-tu|was kannst du)/i],
  ['time', /(what time is it|what's the time|kitne baje|time kya|qué hora|quelle heure|wie spät)/i],
  ['groceries', /(grocer|shopping|buy|kharid|lista|courses|einkauf|compras|belanja)/i],
  ['bills', /(bills?|due|payments?|pay|bhugtan|facturas?|factures?|rechnungen|contas|tagihan)/i],
  ['money', /(money|budget|left|spent|spend|paisa|paise|kharch|dinero|gast|argent|dépens|geld|ausgeg|dinheiro|gastei|uang)/i],
  ['routine', /(skin|skincare|hair|routine|rutina|peau|haut|pele|kulit)/i],
  ['rules', /(rules?|niyam|reglas?|règles?|regeln?|regras?|aturan)/i],
  ['overdue', /(overdue|late|missed|pending|baaki|atrasad|en retard|überfällig|terlambat)/i],
  ['tomorrow', /(tomorrow|kal|mañana|manana|demain|morgen|amanhã|besok)/i],
  ['next', /(next|now|first|abhi|ahora|maintenant|jetzt|agora|sekarang)/i],
  ['briefing', /(brief|summary|my day|plan for today|what's up|good morning|morning|update|status|overview|din kaisa|mi día|ma journée|mein tag|meu dia|hariku)/i],
  ['today', /(today|aaj|hoy|aujourd'hui|heute|hoje|hari ini|tasks?|agenda|schedule)/i],
];

const GROCERY_MENTION =
  /(grocer(y|ies)( list)?|shopping list|shopping|(?:to|on|in|into) (?:my |the )?list|list (mein|me|pe|par)|saman|samaan|lista de (la )?compra|a la lista|liste de courses|à la liste|einkaufsliste|auf die liste|lista de compras|na lista|daftar belanja)/i;
const GROCERY_VERB = /^(add|put|buy|get|pick up|grab|need|we need|i need|we're out of|out of|we are out of|lena hai|lana hai|le aana|kharidna|khareedna|chahiye|añade|agrega|compra|comprar|necesito|ajoute|acheter|il faut|füge|kaufen|brauche|adicione|comprar|preciso|tambah|beli|perlu)\b/i;
const GROCERY_STRIP = new RegExp(
  [
    String.raw`^(please |pls |can you |could you )`,
    GROCERY_VERB.source.replace(/^\^/, '^'),
    String.raw`\b(to|on|in|into|onto) (my |the |our )?(grocery|groceries|shopping)( list)?\b`,
    String.raw`\b(to|on|in|into) (my |the |our )?list\b`,
    String.raw`\b(grocery|groceries|shopping) list\b`,
    String.raw`\blist (mein|me|pe|par)( daal do| dal do| daalo| add karo)?\b`,
    String.raw`\b(a la|en la) lista( de (la )?compra)?\b`,
    String.raw`\bà la liste( de courses)?\b`,
    String.raw`\bauf die (einkaufs)?liste\b`,
    String.raw`\bna lista( de compras)?\b`,
    String.raw`\b(ke )?daftar belanja\b`,
    String.raw`\b(please|pls|too|also|bhi|daal do|dal do|add karo|le aana)\b`,
  ].join('|'),
  'gi',
);

const EXPENSE_VERB =
  /(spent|spend|paid|i paid|pay(?:ed)? for|bought|cost me|costs|expense|kharch(a|e)?|kharcha kiya|diye|de diye|laga|lage|gasté|gaste|pagué|pague|compré|dépensé|payé|acheté|ausgegeben|bezahlt|gekauft|gastei|paguei|comprei|habis|bayar|beli)/i;
const BILL_HINT = /(\bbill\b|subscription|\bemi\b|\brent\b|kiraya|factura|facture|rechnung|conta|tagihan|monthly|every month|har mahine|cada mes|chaque mois|monatlich|todo mês|setiap bulan)/i;
const BILL_VERB = /^(add|new|set( up)?|create|my|jodo|añade|agrega|ajoute|füge|adicione|tambah)\b|\bdue\b|every month|monthly|har mahine|cada mes|chaque mois|monatlich|todo mês|setiap bulan/i;
const INCOME = /(salary|income|i earn|i make|paycheck|stipend|tankhwah|tankha|kamai|sueldo|salario|ingreso|salaire|revenu|gehalt|einkommen|salário|renda|gaji|penghasilan)/i;

const NOTE = /^(note( this)?( down)?|take (a )?note|make a note|write (this )?down|jot down|remember (that|this)|save (a )?note|note that|nota|anota|apunta|toma nota|prends note|note que|notiz|merk dir|anote|lembre que|catat|likh lo|likh do|yaad rakhna|yaad rakho|note karo)\s*[:,-]?\s*/i;
const RULE = /^(new rule|add (a )?rule|make (it )?a rule|make a rule|create (a )?rule|rule|my rule is|set (a )?rule|niyam|naya niyam|nueva regla|regla|nouvelle règle|règle|neue regel|regel|nova regra|regra|aturan baru)\s*[:,-]?\s*/i;
const FOCUS = /^(start|begin|let'?s|lets)?\s*(a |an )?(\d+)?\s*(-|\s)?(min(ute)?s?)?\s*(focus|pomodoro|deep work|concentration)( session| timer| block)?( for (\d+)\s*(min(ute)?s?)?)?( on (.+))?$/i;
const FOCUS2 = /^(focus|concentrate) (for|on) (.+)$/i;
const DONE = /^(mark |set )?(.+?) (as )?(done|complete|completed|finished)$|^(i )?(have |'ve )?(finished|completed|done with|did) (.+)$|^(.+?) (ho gaya|ho gayi|kar liya|kar li|khatam)$|^(terminé|termine|acabé|hecho|fini|erledigt|feito|selesai) (.+)$/i;
const ROUTINE = /(morning|night|evening|am|pm|subah|raat|hair|baal)?\s*(skin ?care|skin|routine|hair ?care|hair wash|baal)\s*(routine)?\s*(done|complete|completed|finished|ho gaya|ho gayi|kar liya|hecho|fini|erledigt|feito|selesai)/i;

function routineSection(text: string): RoutineSection {
  if (/hair|baal|cabello|cheveux|haare|cabelo|rambut/i.test(text)) return 'hair';
  if (/morning|am\b|subah|mañana|matin|morgen|manhã|pagi/i.test(text)) return 'morning';
  if (/night|evening|pm\b|raat|shaam|noche|soir|nuit|abend|nacht|noite|malam/i.test(text)) return 'night';
  return new Date().getHours() < 15 ? 'morning' : 'night';
}

function logIntent(t: string): RouteResult | null {
  const water =
    /(\d+(?:\.\d+)?)\s*(ml|l|litres?|liters?|glass(?:es)?|gilaas|glas|vasos?|verres?|gläser|copos?|gelas)\b[^.]*?(water|paani|pani|agua|eau|wasser|água|air)?/i.exec(t);
  const waterWord = /(water|paani|pani|agua|eau|wasser|água|\bair\b)/i.test(t);
  const drank = /(drank|drink|had|piya|pi liya|bebí|tomé|j'ai bu|bu |getrunken|bebi|minum|log)/i.test(t);
  if (water && (waterWord || /glass/i.test(water[2])) && (drank || waterWord)) {
    const n = Number(water[1]);
    const unit = water[2].toLowerCase();
    const ml = /^(l|litre|liter)/.test(unit) ? n * 1000 : /^ml/.test(unit) ? n : n * 250;
    return hi({ kind: 'log', waterMl: Math.round(ml) });
  }
  if (/^(log )?(a )?(glass|bottle) of water$|^(i )?(drank|had) (some |a glass of )?water$|^paani piya$/i.test(t)) return hi({ kind: 'log', waterMl: 250 });
  const mood = /\b(mood|feeling|feel|energy)\b[^\d]*(\d)\s*(\/\s*5|out of 5)?/i.exec(t);
  if (mood && Number(mood[2]) >= 1 && Number(mood[2]) <= 5) {
    return hi(/energy/i.test(mood[1]) ? { kind: 'log', energy: Number(mood[2]) } : { kind: 'log', mood: Number(mood[2]) });
  }
  if (/^(i('m| am)? )?feel(ing)? (great|amazing|awesome|fantastic|very good)$/i.test(t)) return hi({ kind: 'log', mood: 5 });
  if (/^(i('m| am)? )?feel(ing)? (good|fine|ok|okay|alright)$/i.test(t)) return hi({ kind: 'log', mood: 4 });
  if (/^(i('m| am)? )?feel(ing)? (meh|so-so|tired|low|bad|sad|stressed|anxious)$/i.test(t)) return hi({ kind: 'log', mood: 2 });
  if (/^(i )?(did|finished|completed|done with)? ?(my )?(workout|gym|exercise|training|run|yoga)( done)?$|^(i )?worked out$|^gym (done|ho gaya)$|^workout (done|complete|ho gaya)$/i.test(t))
    return hi({ kind: 'log', workout: true });
  const steps = /(\d[\d,]*)\s*(steps|kadam|pasos|pas|schritte|passos|langkah)/i.exec(t);
  if (steps) return hi({ kind: 'log', steps: Number(steps[1].replace(/,/g, '')) });
  return null;
}

/** Clean grocery phrasing into items. */
const GENERIC = /^(groceries|grocery|shopping|stuff|things|items|saman|samaan|sabzi|la compra|compras|courses|einkauf|belanja)$/i;
function groceryItems(t: string) {
  const cleaned = t.replace(GROCERY_STRIP, ' ').replace(/\s{2,}/g, ' ').trim();
  return parseGroceryInput(cleaned).filter((i) => !GENERIC.test(i.name));
}

export function routeInput(input: string): RouteResult {
  const text = input.trim().replace(/\s+/g, ' ');
  const t = text.replace(/[.!]+$/, '');
  const low = t.toLowerCase();
  if (!t) return { kind: 'task', text: '', confidence: 'low' };

  if (STOP.test(low)) return hi({ kind: 'stop' });

  // Explicit prefixes win.
  const note = NOTE.exec(t);
  if (note && t.length > note[0].length) {
    const body = t.slice(note[0].length).trim();
    const firstLine = body.split(/[.\n]/)[0].slice(0, 60);
    return hi({ kind: 'note', title: firstLine, body });
  }
  const rule = RULE.exec(t);
  if (rule && t.length > rule[0].length + 2) {
    const r = t.slice(rule[0].length).trim();
    return hi({ kind: 'rule', text: r.charAt(0).toUpperCase() + r.slice(1) });
  }

  // Navigation: "open money"
  const nav = NAV_VERB.exec(t);
  if (nav) {
    const rest = t.slice(nav[0].length);
    const hit = NAV.find(([, re]) => re.test(rest));
    if (hit && rest.split(' ').length <= 4) return hi({ kind: 'navigate', screen: hit[0] });
  }

  // Repeating reminder: "remind me to drink water every 2 hours", "har 2 ghante paani yaad dilana"
  const rem = repeatingReminder(t);
  if (rem) return hi(rem);

  // Questions
  if (QUESTION.test(low) && !ADD_VERB.test(low)) {
    const q = QUERIES.find(([, re]) => re.test(low));
    return hi({ kind: 'query', q: q ? q[0] : 'briefing' });
  }
  if (/^(brief me|briefing|good morning|morning briefing|daily briefing|what'?s up|status|summary|my day)$/i.test(low)) return hi({ kind: 'query', q: 'briefing' });

  // Routine done
  if (ROUTINE.test(low) && !/\b(remind|add|at \d)/i.test(low)) return hi({ kind: 'routine', section: routineSection(low) });

  // Focus
  const f = FOCUS.exec(low);
  if (f && /focus|pomodoro|deep work|concentration/.test(low)) {
    const minutes = Number(f[3] || f[10]) || undefined;
    return hi({ kind: 'focus', minutes, task: f[13]?.trim() });
  }
  const f2 = FOCUS2.exec(low);
  if (f2) {
    const m = /(\d+)\s*min/.exec(f2[3]);
    return hi({ kind: 'focus', minutes: m ? Number(m[1]) : undefined, task: m ? undefined : f2[3] });
  }

  // Logging (water, mood, workout, steps)
  const log = logIntent(low);
  if (log) return log;

  // Income
  if (INCOME.test(low)) {
    const a = parseAmount(t);
    if (a && !/\b(remind|call|email)\b/i.test(low)) {
      const name = /freelanc/i.test(low) ? 'Freelance' : /rent(al)? income|kiraya/i.test(low) ? 'Rental income' : 'Salary';
      return hi({ kind: 'income', name, amount: a.amount });
    }
  }

  // Bills: "wifi bill 799 due on the 7th", "add rent 15000 on the 1st every month"
  if (BILL_HINT.test(low) && BILL_VERB.test(low) && !EXPENSE_VERB.test(low)) {
    const a = parseAmount(t.replace(/\b(\d{1,2})(st|nd|rd|th)\b/gi, ''));
    const due = dueDayOf(t);
    if (a && due) {
      const name =
        t
          .replace(/^(add|new|set up|set|create|my|jodo|añade|agrega|ajoute|füge|adicione|tambah)\s+(a |an |my )?/i, '')
          .replace(/\b\d{1,2}(st|nd|rd|th|er|º|°)\b/gi, ' ')
          .replace(new RegExp(NUM, 'gi'), ' ')
          .replace(/\b(bill|is|of|for|due|on|by|the|every month|monthly|each month|har mahine|tarikh|st|nd|rd|th|a month|per month)\b/gi, ' ')
          .replace(/\s{2,}/g, ' ')
          .trim() || 'Bill';
      const pretty = name.charAt(0).toUpperCase() + name.slice(1);
      return hi({ kind: 'bill', name: pretty, amount: a.amount, dueDay: due, cat: guessMoneyCat(low) === 'other' ? 'bills' : guessMoneyCat(low) });
    }
  }

  // Expenses: "spent 450 on dinner", "200 ka petrol", "paid 1200 for shoes"
  const amt = parseAmount(t);
  const hindiExpense = /^\s*(?:₹|rs\.?)?\s?\d[\d,]*(?:\.\d+)?\s?(?:k)?\s*(ka|ki|ke)\s+\S+/i.test(low);
  if (amt && (EXPENSE_VERB.test(low) || hindiExpense) && !/\b(remind|at \d{1,2}(:\d{2})?\s?(am|pm)?|tomorrow|kal|baje)\b/i.test(low)) {
    const note = t
      .replace(amt.raw, ' ')
      .replace(EXPENSE_VERB, ' ')
      .replace(/^\s*(i|we|maine|humne|yo|j'ai|ich|eu|saya)\b/i, ' ')
      .replace(/\b(on|for|at|in|ka|ki|ke|par|pe|en|pour|für|für|em|para|untuk|today|aaj)\b/gi, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
    return hi({ kind: 'expense', amount: amt.amount, cat: guessMoneyCat(low), note: note ? note.charAt(0).toUpperCase() + note.slice(1) : undefined });
  }

  // Groceries: explicit list mention, or "buy/need X" where X are recognisable groceries and no time is given
  const mentionsList = GROCERY_MENTION.test(low);
  const hasTime = /\b(\d{1,2}(:\d{2})?\s?(am|pm)|at \d|tomorrow|today|tonight|kal|aaj|baje|mañana|demain|morgen|amanhã|besok|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(low);
  if (mentionsList && !/^(open|show|go to|read|what)/i.test(low)) {
    const items = groceryItems(t);
    if (items.length) return hi({ kind: 'grocery', items });
  }
  if (GROCERY_VERB.test(low) && !hasTime) {
    const items = groceryItems(t);
    if (items.length && items.every((i) => i.cat !== 'other' || guessGroceryCat(i.name) !== 'other')) return hi({ kind: 'grocery', items });
  }

  // Mark a task done
  const d = DONE.exec(t);
  if (d) {
    const match = (d[2] || d[8] || d[9] || d[12] || '').replace(/^(the |my )/i, '').trim();
    if (match && !/^(workout|gym|exercise)$/i.test(match)) return hi({ kind: 'done', match });
  }

  return { kind: 'task', text: t, confidence: 'low' };
}

/** Lower-cased name of where something was saved, for toasts and spoken replies. */
const EVERY =
  /\b(?:every|each|har|cada|chaque|toutes les|tous les|alle|setiap|tiap)\s+(?:(\d+(?:[.,]\d+)?|an?|one|half an?|ek|aadha|una?|une?|eine?|uma?|satu)\s*)?(hours?|hrs?|h|ghante?|ghanta|minutes?|mins?|min|horas?|heures?|stunden?|stunde|jam|menit)\b|\b(hourly|har ghante|stündlich|cada hora|toutes les heures)\b/i;
const WINDOW = /\b(?:from|between|se|de|von|dari)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:to|and|-|–|tak|a|à|bis|sampai|até)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i;
const RKIND: [ReminderKind, RegExp][] = [
  ['water', /(water|paani|pani|hydrate|agua|eau|wasser|água|air minum)/i],
  ['stretch', /(stretch|stand up|posture|exercise|estira|étire|dehn|alongar|peregangan)/i],
  ['eyes', /(\beyes?\b|screen break|aankh|ojos|yeux|augen|olhos|\bmata\b)/i],
  ['medicine', /(medicine|meds|pills?|tablets?|dawai|dawa|medicina|médicament|medikament|remédio|obat)/i],
  ['walk', /(\bwalk|tehel|caminar|marcher|spazier|caminhar|jalan)/i],
];
function hourOf(h: string, m: string | undefined, ap: string | undefined, pm: boolean) {
  let hh = Number(h);
  if (ap?.toLowerCase() === 'pm' && hh < 12) hh += 12;
  if (ap?.toLowerCase() === 'am' && hh === 12) hh = 0;
  if (!ap && pm && hh < 12) hh += 12;
  return `${String(Math.min(23, hh)).padStart(2, '0')}:${(m ?? '00').padStart(2, '0')}`;
}
function repeatingReminder(t: string): Routed | null {
  const e = EVERY.exec(t);
  if (!e) return null;
  let everyMin = 60;
  if (!e[3]) {
    const raw = (e[1] ?? '1').toLowerCase();
    const n = /^(half|aadha)/.test(raw) ? 0.5 : /^\d/.test(raw) ? parseFloat(raw.replace(',', '.')) : 1;
    everyMin = /^(m|min|menit)/i.test(e[2]) ? Math.round(n) : Math.round(n * 60);
  }
  everyMin = Math.max(15, Math.min(12 * 60, everyMin));
  const w = WINDOW.exec(t);
  // "from 9 to 9" → 09:00–21:00; an end hour not after the start means the evening.
  const from = w ? hourOf(w[1], w[2], w[3], false) : undefined;
  const until = w ? hourOf(w[4], w[5], w[6], !w[6] && Number(w[4]) <= Number(w[1])) : undefined;
  const rkind = RKIND.find(([, re]) => re.test(t))?.[0] ?? 'custom';
  const title = t
    .replace(e[0], ' ')
    .replace(w ? w[0] : /(?!)/, ' ')
    .replace(/^(please\s+)?(remind me( to)?|reminder( to)?|set a reminder( to)?|recu[eé]rdame|rappelle-moi( de)?|erinnere mich( an| daran)?|lembre-me( de)?|ingatkan saya( untuk)?)\s*/i, '')
    .replace(/\b(yaad dila(na|o|do|iye)?|remind me)\b/i, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.-]+|[\s,.-]+$/g, '');
  return { kind: 'reminder', rkind, title: rkind === 'custom' ? title.charAt(0).toUpperCase() + title.slice(1) : '', everyMin, from, until };
}

export const ROUTE_SCREEN: Partial<Record<Routed['kind'], Screen>> = {
  reminder: 'reminders',
  grocery: 'groceries',
  expense: 'money',
  bill: 'money',
  income: 'money',
  note: 'notes',
  rule: 'rules',
  routine: 'selfcare',
  task: 'index',
};

export const wordTest = word;
