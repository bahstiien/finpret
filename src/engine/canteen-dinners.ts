import { addDays, isoWeekday, mondayOf } from "@/lib/dates";
import { type DatedMenu, groupsOf, splitByDate } from "./canteen";

/**
 * Outil public « dîners selon la cantine » : lit une semaine de menus collée, puis choisit pour chaque jour un dîner
 * qui n'a aucune base commune avec le midi (même règle que l'alerte doublon). Pur : tourne dans le navigateur.
 */

/** Midi d'un jour d'école. 1 = lundi … 5 = vendredi. */
export type CanteenLunch = { day: number; text: string };
/** `groups` : bases du dîner (`recipeGroups`). */
export type DinnerOption = { slug: string; groups: readonly string[] };
export type DinnerPick<T extends DinnerOption> = CanteenLunch & {
  /** Bases reconnues au menu du midi. */
  groups: string[];
  dinner: T | null;
};

const WEEKDAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi"];
const WEEKDAY_RE = new RegExp(`(?<!\\p{L})(${WEEKDAYS.join("|")})(?!\\p{L})`, "giu");

/** « Lundi : …, Mardi : … », sans date. Un jour écrit deux fois garde son premier menu. */
function splitByWeekday(text: string): CanteenLunch[] {
  const hits = [...text.matchAll(WEEKDAY_RE)];
  const out = new Map<number, string>();
  hits.forEach((m, i) => {
    const day = WEEKDAYS.indexOf(m[1]!.toLowerCase()) + 1;
    const body = text
      .slice(m.index + m[0].length, hits[i + 1]?.index ?? text.length)
      .replace(/\s*\n\s*/g, ", ")
      .replace(/\s{2,}/g, " ")
      // « Lundi 4 : » : le numéro du jour n'est pas un plat.
      .replace(/^[\s\d:.,–-]+|[\s,;:–-]+$/g, "");
    if (body.length >= 3 && !out.has(day)) out.set(day, body.slice(0, 300));
  });
  return [...out].sort(([a], [b]) => a - b).map(([day, t]) => ({ day, text: t }));
}

/** Une seule semaine d'un menu daté : la première qui n'est pas passée, sinon la dernière. */
function oneWeek(menus: DatedMenu[], today: string): CanteenLunch[] {
  const school = menus.filter((m) => isoWeekday(m.date) <= 5);
  const thisMonday = mondayOf(today);
  // Le week-end, la semaine qui se termine est passée.
  const from = isoWeekday(today) > 5 ? addDays(thisMonday, 7) : thisMonday;
  const first = school.find((m) => m.date >= from) ?? school.at(-1);
  if (!first) return [];
  const monday = mondayOf(first.date);
  return school
    .filter((m) => mondayOf(m.date) === monday)
    .map((m) => ({ day: isoWeekday(m.date), text: m.text }));
}

/** Midis lus dans un texte collé, avec ou sans dates ; vide si aucun jour n'est reconnu. */
export function readCanteenWeek(text: string, today: string): CanteenLunch[] {
  // NFC : un texte copié d'un PDF peut porter ses accents à part, et « purée » ne serait plus reconnu.
  // « 1/2 pomelo » n'est pas le 1er février.
  const clean = text.normalize("NFC").replace(/(?<![\d/])1\/2(?=\s+\p{Ll})/gu, "½");
  const dated = splitByDate(clean, today);
  const named = splitByWeekday(clean);
  return dated.length >= named.length ? oneWeek(dated, today) : named;
}

/** Ordre stable pour un même texte. */
function rank(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Un dîner par midi, jamais deux fois le même, sans base commune avec le midi. À choix égal, le dîner qui répète le
 * moins les bases des autres soirs. Même menu et même `round` : même proposition. `null` si tout dîner restant ferait doublon.
 */
export function dinnersFor<T extends DinnerOption>(
  lunches: readonly CanteenLunch[],
  options: readonly T[],
  round = 0,
): DinnerPick<T>[] {
  // Le menu entre dans le tirage : sinon tout le monde verrait d'abord les mêmes dîners que l'exemple.
  const seed = `${round}#${lunches.map((l) => l.text).join("#")}`;
  const order = options
    .map((o) => [rank(`${seed}#${o.slug}`), o] as const)
    .sort((a, b) => a[0] - b[0])
    .map(([, o]) => o);
  const used = new Set<string>();
  const seen = new Set<string>();
  return lunches.map((lunch) => {
    const groups = groupsOf(lunch.text);
    const repeats = (o: T) => o.groups.filter((g) => seen.has(g)).length;
    const dinner =
      order
        .filter((o) => !used.has(o.slug) && !o.groups.some((g) => groups.includes(g)))
        .reduce<T | null>((best, o) => (best && repeats(best) <= repeats(o) ? best : o), null);
    if (dinner) {
      used.add(dinner.slug);
      dinner.groups.forEach((g) => seen.add(g));
    }
    return { ...lunch, groups, dinner };
  });
}
