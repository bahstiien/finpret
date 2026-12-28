import { engineFr } from "@/i18n/engine";
import { addDays, isoWeekday } from "@/lib/dates";

/** Mots de l'école (spec-papiers-ecole.md §3, §4, §2.8) : dates, répétitions, rappel et regroupement. */

const t = engineFr.school;

export type ItemKind = "sign" | "pay" | "bring" | "date";
export const ITEM_KINDS: ItemKind[] = ["sign", "pay", "bring", "date"];
export const WEEKDAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"] as const;
export type Weekday = (typeof WEEKDAYS)[number];
export const weekdayOf = (iso: string): Weekday => WEEKDAYS[isoWeekday(iso) - 1]!;

export const MAX_REPEAT = 60;
export const MAX_REMINDER = 240;

// ---------------------------------------------------------------------------
// Dates (§3)
// ---------------------------------------------------------------------------

export type WrittenDate = {
  day: number | null;
  month: number | null;
  year: number | null;
  weekday: Weekday | null;
};
export type Doubt = "missing" | "weekday" | "past" | "far";
export type DraftDate = { iso: string | null; doubt: Doubt | null; said: string; options: string[] };

const dayNumber = (iso: string) => Date.parse(`${iso}T12:00:00Z`) / 86_400_000;

/** null si la date n'existe pas (31 février). */
function toIso(year: number, month: number, day: number): string | null {
  const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const time = Date.parse(`${iso}T12:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(iso) ? iso : null;
}

/** Date écrite dans le mot → vraie date, ou le doute à lever avec le parent (§3.2). */
export function resolveDate({ day, month, year, weekday }: WrittenDate, today: string): DraftDate {
  const said = [weekday, day, month ? t.months[month - 1] : null].filter(Boolean).join(" ");
  const missing: DraftDate = { iso: null, doubt: "missing", said, options: [] };
  if (!day || !month) return missing;
  const thisYear = Number(today.slice(0, 4));
  // Sans année écrite : entre il y a 7 jours et dans 365 jours. Avec le bon jour de semaine, sinon au plus près.
  const candidates = (year ? [year] : [thisYear - 1, thisYear, thisYear + 1, thisYear + 2])
    .map((y) => toIso(y, month, day))
    .filter((iso): iso is string => iso !== null)
    .filter((iso) => year || (iso >= addDays(today, -7) && iso <= addDays(today, 365)))
    .sort((a, b) => Math.abs(dayNumber(a) - dayNumber(today)) - Math.abs(dayNumber(b) - dayNumber(today)));
  const iso = candidates.find((c) => weekday && weekdayOf(c) === weekday) ?? candidates[0];
  if (!iso) return missing;
  const draft = { iso, said, options: [] as string[] };
  if (weekday && weekdayOf(iso) !== weekday) {
    // La date la plus proche qui tombe le jour écrit, et la date écrite.
    const ahead = (WEEKDAYS.indexOf(weekday) - WEEKDAYS.indexOf(weekdayOf(iso)) + 7) % 7;
    const other = addDays(iso, ahead <= 3 ? ahead : ahead - 7);
    return { ...draft, doubt: "weekday", options: [other, iso].sort() };
  }
  if (iso < today) return { ...draft, doubt: "past" };
  if (dayNumber(iso) - dayNumber(today) > 270) return { ...draft, doubt: "far", options: [iso] };
  return { ...draft, doubt: null };
}

/** Chaque semaine entre deux dates comprises, à partir d'aujourd'hui, 60 dates au plus (§3.3). */
export function expandRepeat(weekday: Weekday, from: string, to: string, today: string): string[] {
  const start = from > today ? from : today;
  const first = addDays(start, (WEEKDAYS.indexOf(weekday) - (isoWeekday(start) - 1) + 7) % 7);
  const dates: string[] = [];
  for (let d = first; d <= to && dates.length < MAX_REPEAT; d = addDays(d, 7)) dates.push(d);
  return dates;
}

// ---------------------------------------------------------------------------
// Sujets sensibles (§7.3)
// ---------------------------------------------------------------------------

// Sur le texte en minuscules et sans accents.
const SENSITIVE = [
  // Santé
  /\bvaccin|allerg|\bpai\b|\bpoux\b|\bsante\b|medic|medecin|ordonnance|maladie|malade|gastro|varicelle|covid|handicap|asthm|diabet|epilep|orthophon|psycholog/,
  // Garde et famille
  /garde (alternee|partagee)|droit de garde|divorce|autorite parentale/,
  // Religion
  /religi|catechisme|aumonerie|ramadan|casher|halal/,
  // Lien, e-mail, téléphone, IBAN
  /https?:\/\/|\bwww\.|\b[\w-]+\.(fr|com|org|net)\b/,
  /\S+@\S+\.\S+/,
  /(\+33|\b0033|\b0)[\s.-]*[1-9]([\s.-]*\d{2}){4}\b/,
  /\biban\b|\b[a-z]{2}\d{2}([\s-]?\d{4}){3,}/,
];

/** Vrai si la ligne parle de santé, de garde, de religion, ou porte un lien, un contact ou un IBAN. */
export function isSensitive(label: string): boolean {
  const text = plain(label);
  return SENSITIVE.some((r) => r.test(text));
}

/** Sans accents ni majuscules. */
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// ---------------------------------------------------------------------------
// Agir sur la semaine (§6)
// ---------------------------------------------------------------------------

export type Hint = "picnic" | "cake" | "evening";

/** Ce que la semaine peut faire d'une ligne, reconnu à son texte : ni colonne, ni question à l'IA. */
export function hintOf({ kind, label, time }: { kind: ItemKind; label: string; time: string | null }) {
  const text = plain(label).replaceAll("-", " ");
  // Un rendez-vous à partir de 15 h (fête de l'école le soir) ne remplace pas la cantine du midi.
  const lunch = kind === "bring" || (kind === "date" && (!time || time < "15:00"));
  if (lunch && /pique ?nique|panier ?repas/.test(text)) return "picnic";
  if (kind === "bring" && /gateau|cake|crepe|gouter a partager/.test(text)) return "cake";
  if (kind === "date" && time && time >= "17:00" && time <= "21:00") return "evening";
  return null;
}

/** « enfant:date » des pique-niques : ces jours-là, la cantine de cet enfant n'a pas lieu. */
export const picnicKeys = (items: SchoolItem[]) =>
  new Set(items.filter((i) => hintOf(i) === "picnic").map((i) => `${i.memberId}:${i.date}`));

// ---------------------------------------------------------------------------
// Textes d'une ligne et rappel de la veille (§4)
// ---------------------------------------------------------------------------

/** « 18:00 » → « 18 h », « 08:30 » → « 8 h 30 ». */
export const clock = (time: string) => {
  const [h, m] = time.split(":");
  return `${Number(h)} h${m === "00" ? "" : ` ${m}`}`;
};

/** « autorisation piscine à rendre », « réunion de parents à 18 h ». */
export function itemText({
  kind,
  label,
  time,
}: {
  kind: ItemKind;
  label: string;
  time: string | null;
}): string {
  if (kind === "sign") return t.toSign(label);
  if (kind === "pay") return t.toPay(label);
  return time ? t.at(label, clock(time)) : label;
}

/** « Léo », « Léo et Emma », « Léo, Emma et Zoé ». */
export const andList = (names: string[]) =>
  names.length > 1 ? `${names.slice(0, -1).join(", ")} ${t.and} ${names.at(-1)}` : (names[0] ?? "");

export type ReminderItem = {
  memberId: string;
  kind: ItemKind;
  label: string;
  time: string | null;
  doneAt: string | null;
};

/** Texte du rappel pour les lignes de demain, enfants dans l'ordre du foyer ; null s'il n'y a rien à dire. */
export function reminderText(items: ReminderItem[], children: { id: string; name: string }[]): string | null {
  // Les enfants qui ont exactement les mêmes choses partagent leur phrase (« Léo et Emma : pique-nique. »).
  const groups = new Map<string, { names: string[]; items: ReminderItem[] }>();
  for (const child of children) {
    const own = items
      .filter((i) => i.memberId === child.id && !i.doneAt)
      .sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || (a.time ?? "").localeCompare(b.time ?? ""));
    if (own.length === 0) continue;
    const key = own.map((i) => `${i.kind}|${i.label}|${i.time}`).join("\n");
    const group = groups.get(key);
    if (group) group.names.push(child.name);
    else groups.set(key, { names: [child.name], items: own });
  }
  if (groups.size === 0) return null;

  const total = [...groups.values()].reduce((n, g) => n + g.items.length, 0);
  /** Les `count` premières choses, puis combien il en reste. */
  const render = (count: number) => {
    let left = count;
    const sentences = [];
    for (const { names, items: own } of groups.values()) {
      const shown = own.slice(0, left);
      left -= shown.length;
      if (shown.length === 0) break;
      const of = (kind: ItemKind) => shown.filter((i) => i.kind === kind).map((i) => i.label);
      const parts = [
        of("bring").join(", "),
        of("sign").length ? t.toSign(of("sign").join(", ")) : "",
        of("pay").length ? t.toPay(of("pay").join(", ")) : "",
        ...shown.filter((i) => i.kind === "date").map(itemText),
      ];
      sentences.push(`${andList(names)} : ${parts.filter(Boolean).join(" ; ")}.`);
    }
    if (count < total) sentences.push(t.more(total - count));
    return sentences.join(" ");
  };
  for (let count = total; count > 1; count--) {
    const text = render(count);
    if (text.length <= MAX_REMINDER) return text;
  }
  return render(1);
}

// ---------------------------------------------------------------------------
// Page École et carte du jour (§2.8)
// ---------------------------------------------------------------------------

/** Dans un rappel, les objets d'abord ; dans les listes, ce qu'il faut rendre et payer d'abord. */
const ORDER: Record<ItemKind, number> = { bring: 0, sign: 1, pay: 2, date: 3 };
const LIST_ORDER: Record<ItemKind, number> = { sign: 0, pay: 1, bring: 2, date: 3 };

export type SchoolItem = {
  id: string;
  paperId: string;
  memberId: string;
  kind: ItemKind;
  label: string;
  date: string;
  time: string | null;
  doneAt: string | null;
  /** Un article des courses porte déjà l'identifiant de cette ligne. */
  inShopping?: boolean;
};

export type ItemRow = {
  /** Lignes cochées ou supprimées ensemble (plusieurs enfants). */
  ids: string[];
  memberIds: string[];
  kind: ItemKind;
  label: string;
  date: string;
  time: string | null;
  done: boolean;
  /** L'une des lignes réunies est déjà dans les courses. */
  inShopping: boolean;
  /** À rendre ou à payer dont la date est passée. */
  late: boolean;
  /** Répétition : dernière date, et toutes les lignes à venir (celle-ci comprise). */
  repeat: { until: string; ids: string[] } | null;
};

/** Une série = les dates d'une même saisie, pour la même chose, le même jour de semaine. */
const series = (i: { paperId: string; kind: ItemKind; label: string; time: string | null; date: string }) =>
  [i.paperId, i.kind, i.label, i.time, weekdayOf(i.date)].join("|");

/** Une ligne par date, type et texte : les enfants sont réunis. `children` donne leur ordre. */
export function mergeChildren(items: SchoolItem[], today: string, children: string[]): ItemRow[] {
  const rank = (memberId: string) => children.indexOf(memberId);
  const rows = new Map<string, ItemRow>();
  for (const i of [...items].sort((a, b) => rank(a.memberId) - rank(b.memberId))) {
    const done = i.doneAt !== null;
    const key = [i.date, i.kind, i.label, i.time, done].join("|");
    const row = rows.get(key);
    if (row) {
      row.ids.push(i.id);
      row.memberIds.push(i.memberId);
      row.inShopping ||= !!i.inShopping;
    } else {
      rows.set(key, {
        ids: [i.id],
        memberIds: [i.memberId],
        kind: i.kind,
        label: i.label,
        date: i.date,
        time: i.time,
        done,
        inShopping: !!i.inShopping,
        late: !done && i.date < today && (i.kind === "sign" || i.kind === "pay"),
        repeat: null,
      });
    }
  }
  return [...rows.values()].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      rank(a.memberIds[0]!) - rank(b.memberIds[0]!) ||
      LIST_ORDER[a.kind] - LIST_ORDER[b.kind] ||
      a.label.localeCompare(b.label),
  );
}

/**
 * Sépare « à venir » (non coché : à partir d'aujourd'hui, ou à rendre et payer en retard) de « fait ou passé ».
 * Une répétition n'apparaît qu'une fois à venir, à sa prochaine date.
 */
export function groupItems(
  items: SchoolItem[],
  today: string,
  children: string[],
): { upcoming: ItemRow[]; past: ItemRow[] } {
  const bySeries = new Map<string, SchoolItem[]>();
  for (const i of items) bySeries.set(series(i), [...(bySeries.get(series(i)) ?? []), i]);
  const hidden = new Set<string>();
  const repeats = new Map<string, { until: string; ids: string[] }>();
  for (const all of bySeries.values()) {
    // Reconnue à toutes ses dates, passées comprises : la dernière à venir reste une répétition.
    const list = all.filter((i) => !i.doneAt && i.date >= today);
    if (list.length === 0 || new Set(all.map((i) => i.date)).size < 2) continue;
    const dates = list.map((i) => i.date).sort();
    const repeat = { until: dates.at(-1)!, ids: list.map((i) => i.id) };
    for (const i of list) {
      if (i.date === dates[0]) repeats.set(i.id, repeat);
      else hidden.add(i.id);
    }
  }
  const rows = mergeChildren(
    items.filter((i) => !hidden.has(i.id)),
    today,
    children,
  ).map((row) => {
    // Deux saisies séparées pour deux enfants peuvent partager la ligne : leurs deux séries comptent.
    const found = [...new Set(row.ids.flatMap((id) => repeats.get(id) ?? []))];
    if (found.length === 0) return row;
    const until = found
      .map((r) => r.until)
      .sort()
      .at(-1)!;
    return { ...row, repeat: { until, ids: found.flatMap((r) => r.ids) } };
  });
  const upcoming = rows.filter((r) => !r.done && (r.date >= today || r.late));
  return { upcoming, past: rows.filter((r) => !upcoming.includes(r)) };
}
