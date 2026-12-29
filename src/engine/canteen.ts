import { isPresentAt, type Member, type PresenceRule, weekParity } from "./portions";
import { addDays, isoWeekday } from "@/lib/dates";
import type { Library } from "./types";

/** Cantine (§13) : bases alimentaires, alerte doublon avec le dîner, et découpage d'un menu par date. */

/** Dictionnaire `FOOD_GROUPS` du prototype (bases détectées par mots-clés). */
export const FOOD_GROUPS: [string, string[]][] = [
  [
    "pâtes",
    [
      "pâte",
      "pates",
      "spaghetti",
      "coquillette",
      "macaroni",
      "lasagne",
      "tortellini",
      "ravioli",
      "penne",
      "torti",
      "fusilli",
      "farfalle",
      "tagliatelle",
      "gnocchi",
    ],
  ],
  ["riz", ["riz", "risotto", "paella"]],
  [
    "poisson",
    ["poisson", "colin", "cabillaud", "saumon", "thon", "merlu", "lieu ", "hoki", "sardine", "maquereau"],
  ],
  ["volaille", ["poulet", "dinde", "volaille", "nugget", "cordon"]],
  ["bœuf", ["bœuf", "boeuf", "steak", "haché", "bolognaise", "hachis", "chili", "boulette"]],
  ["porc", ["porc", "jambon", "saucisse", "lardon", "knack"]],
  ["œufs", ["omelette", "œuf", "oeuf", "quiche"]],
  [
    "pommes de terre",
    ["frite", "purée", "puree", "pomme de terre", "pommes de terre", "gratin dauphinois", "potatoes"],
  ],
  ["pizza", ["pizza"]],
  ["légumineuses", ["lentille", "pois chiche", "haricots rouges", "flageolet"]],
];

// Un mot-clé ne compte qu'en début de mot : « bœuf » n'est pas un « œuf », « chorizo » n'est pas du « riz ».
const GROUP_RES = FOOD_GROUPS.map(([g, keys]) => [g, new RegExp(`(?<!\\p{L})(${keys.join("|")})`, "u")] as const);

/** `groupsOf` du prototype, sauf qu'il ne reconnaît pas un mot-clé au milieu d'un mot. */
export function groupsOf(text: string | null | undefined): string[] {
  const t = (text ?? "").toLowerCase();
  return GROUP_RES.filter(([, re]) => re.test(t)).map(([g]) => g);
}

/** `recipeGroups` du prototype : nom de la recette et libellés de ses ingrédients. */
export function recipeGroups(
  lib: Pick<Library, "ingredients">,
  r: { n: string; ing?: Record<string, number> } | null | undefined,
) {
  if (!r) return [];
  return groupsOf([r.n, ...Object.keys(r.ing ?? {}).map((k) => lib.ingredients[k]?.l ?? k)].join(" "));
}

/** Bases communes au repas de la cantine et au dîner du même jour (alerte doublon). */
export function duplicateGroups(
  lib: Pick<Library, "ingredients">,
  canteenText: string,
  dinner: { n: string; ing?: Record<string, number> } | null | undefined,
): string[] {
  const dinnerGroups = recipeGroups(lib, dinner);
  return groupsOf(canteenText).filter((g) => dinnerGroups.includes(g));
}

/**
 * Jours de cantine d'un enfant : midis de semaine où il est absent alors qu'il dîne à la maison
 * (« Léo : cantine le midi en semaine », §5). 1 = lundi … 5 = vendredi.
 */
export function canteenDays(
  member: Pick<Member, "id" | "kind" | "archived">,
  presence: readonly PresenceRule[],
  weekStart: string,
  alternatingFrom?: string | null,
): number[] {
  if (member.kind !== "child" || member.archived) return [];
  const parity = weekParity(weekStart, alternatingFrom);
  return [1, 2, 3, 4, 5].filter(
    (d) =>
      !isPresentAt(presence, member.id, d, "lunch", parity) &&
      isPresentAt(presence, member.id, d, "dinner", parity),
  );
}

// ---------------------------------------------------------------------------
// Découpage d'un menu (texte d'un PDF) par date
// ---------------------------------------------------------------------------

const MONTHS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];
const MONTH_RE = MONTHS.map((m) => m.replace("é", "[ée]").replace("û", "[uû]")).join("|");
const WEEKDAY_RE = "lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche";

/** « Lundi 12 octobre », « lundi 12/10 », « 12/10/2026 », « Mardi 1er décembre 2026 ». */
const DATE_RE = new RegExp(
  `(?:(${WEEKDAY_RE})\\s+)?(\\d{1,2})(?:er)?(?:\\s+(${MONTH_RE})(?:\\s+(\\d{4}))?|\\s*[/.-]\\s*(\\d{1,2})(?:\\s*[/.-]\\s*(\\d{2,4}))?)`,
  "giu",
);

export type DatedMenu = { date: string; text: string };

const iso = (y: number, m: number, d: number) =>
  `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/**
 * Menus datés lus dans un texte libre. L'année manquante est celle qui place la date au plus près de `reference`.
 * Chaque menu est le texte entre sa date et la suivante, nettoyé. Les jours sans repas sont ignorés.
 */
export function splitByDate(text: string, reference: string): DatedMenu[] {
  const refYear = Number(reference.slice(0, 4));
  const refTime = Date.parse(`${reference}T12:00:00Z`);
  const hits: { index: number; end: number; date: string }[] = [];
  for (const m of text.matchAll(DATE_RE)) {
    const day = Number(m[2]);
    const month = m[3]
      ? MONTHS.findIndex(
          (x) =>
            x.normalize("NFD").replace(/\p{Diacritic}/gu, "") ===
            m[3]!
              .toLowerCase()
              .normalize("NFD")
              .replace(/\p{Diacritic}/gu, ""),
        ) + 1
      : Number(m[5]);
    // Un nombre seul (« 2 œufs ») n'est pas une date : il faut un jour de la semaine, un mois écrit ou une barre.
    if (!m[1] && !m[3] && !m[5]) continue;
    if (!(day >= 1 && day <= 31 && month >= 1 && month <= 12)) continue;
    let year = Number(m[4] ?? m[6] ?? 0);
    if (year && year < 100) year += 2000;
    if (!year) {
      year = [refYear - 1, refYear, refYear + 1].reduce((best, y) =>
        Math.abs(Date.parse(`${iso(y, month, day)}T12:00:00Z`) - refTime) <
        Math.abs(Date.parse(`${iso(best, month, day)}T12:00:00Z`) - refTime)
          ? y
          : best,
      );
    }
    const date = iso(year, month, day);
    if (Number.isNaN(Date.parse(`${date}T12:00:00Z`)) || new Date(`${date}T12:00:00Z`).getUTCDate() !== day)
      continue;
    hits.push({ index: m.index!, end: m.index! + m[0].length, date });
  }
  const out = new Map<string, string>();
  hits.forEach((h, i) => {
    const body = text
      .slice(h.end, hits[i + 1]?.index ?? text.length)
      .replace(/\s*\n\s*/g, ", ")
      .replace(/\s{2,}/g, " ")
      .replace(/^[\s:,–-]+|[\s,;–-]+$/g, "")
      .trim();
    if (body.length >= 3 && !/^(f[ée]ri[ée]|pas de (repas|cantine)|ferm[ée])/i.test(body)) {
      out.set(h.date, out.has(h.date) ? `${out.get(h.date)}, ${body}` : body.slice(0, 300));
    }
  });
  return [...out].map(([date, t]) => ({ date, text: t })).sort((a, b) => a.date.localeCompare(b.date));
}

// ---------------------------------------------------------------------------
// Menu en grille (une page par semaine, une colonne par jour), lu d'après la position du texte dans le PDF
// ---------------------------------------------------------------------------

/** Morceau de texte d'une page de PDF : position du coin bas gauche et largeur (points). */
export type TextItem = { s: string; x: number; y: number; w: number };

/** « Menus du 02/11/2026 au 06/11/2026 », y compris en lettres espacées. */
const WEEK_RE = /du(\d{1,2})\/(\d{1,2})\/(\d{4})au(\d{1,2})\/(\d{1,2})\/(\d{4})/i;
/** Bandeau « *** Menu 4C *** », « *** Vacances *** », ou un de ses morceaux en lettres espacées. */
const BANNER_RE = /\*\s*\*|^menu/i;
/** Mot en lettres espacées (« t h y m », « M e n u v é g é t a r i e n ») : recollé. */
const SPACED_RE = /^(\S )+\S$/;
const CLOSED_RE = /vacances|f[ée]ri[ée]|pas de (repas|cantine)|ferm[ée]/i;
/** Ligne qui continue le plat précédent : minuscule ou parenthèse au début, ou ligne précédente coupée. */
const CONTINUES_RE = /^[a-zà-ÿœ(]/;
const CUT_RE = /(^|\s)(de|d'|et|à|au|aux|en|la|le|du|des|sauce)$/i;
/** Blanc vertical (points) qui sépare le déjeuner du goûter et de la légende. */
const BLOCK_GAP = 40;

const squash = (s: string) => s.replace(/\s+/g, "");

/**
 * Menus d'un PDF en grille : chaque page annonce sa semaine (« Menus du … au … ») et range les jours en colonnes
 * de même largeur. Le bloc de texte le plus fourni est le déjeuner (le goûter et la légende sont à part).
 * Les jours de vacances ou fériés sont ignorés. Rien si aucune page n'annonce sa semaine.
 */
export function gridMenus(pages: TextItem[][]): DatedMenu[] {
  const out: DatedMenu[] = [];
  for (const items of pages) {
    const header = items.find((i) => WEEK_RE.test(squash(i.s)));
    const m = header && squash(header.s).match(WEEK_RE);
    if (!header || !m) continue;
    const start = iso(+m[3]!, +m[2]!, +m[1]!);
    const end = iso(+m[6]!, +m[5]!, +m[4]!);
    const days: string[] = [];
    for (let d = start; d <= end && days.length < 8; d = addDays(d, 1)) if (isoWeekday(d) <= 5) days.push(d);
    if (!days.length || days.length > 5) continue;

    const blocks: TextItem[][] = [];
    for (const it of items.filter((i) => i.y < header.y).sort((a, b) => b.y - a.y)) {
      const last = blocks.at(-1);
      if (last && last.at(-1)!.y - it.y < BLOCK_GAP) last.push(it);
      else blocks.push([it]);
    }
    const lunch = blocks.reduce<TextItem[]>((a, b) => (b.length > a.length ? b : a), []);
    if (!lunch.length) continue;
    const minX = Math.min(...lunch.map((i) => i.x));
    const band = (Math.max(...lunch.map((i) => i.x + i.w)) - minX) / days.length;

    days.forEach((date, col) => {
      const column = lunch.filter(
        (i) => Math.min(days.length - 1, Math.floor((i.x + i.w / 2 - minX) / band)) === col,
      );
      // Dans la colonne aussi, un grand blanc annonce le goûter.
      const cut = column.findIndex((i, k) => k > 0 && column[k - 1]!.y - i.y >= BLOCK_GAP);
      const lines = (cut < 0 ? column : column.slice(0, cut))
        .map((i) => i.s.trim().replace(/\s{2,}/g, " "))
        .map((l) => (SPACED_RE.test(l) ? squash(l) : l));
      if (lines.some((l) => BANNER_RE.test(l) && CLOSED_RE.test(squash(l)))) return;
      const dishes: string[] = [];
      for (const l of lines) {
        if (BANNER_RE.test(l)) continue;
        const prev = dishes.at(-1);
        if (prev && (CONTINUES_RE.test(l) || CUT_RE.test(prev))) dishes[dishes.length - 1] = `${prev} ${l}`;
        else dishes.push(l);
      }
      const text = dishes.join(", ").slice(0, 300);
      if (text.length >= 3) out.push({ date, text });
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Le découpage par règles est-il crédible ? Les dates restent proches d'aujourd'hui (2 mois avant, 6 mois après) et,
 * pour un découpage du texte (`maxLength`), un menu du jour tient en 250 caractères : au-delà, des jours ont été
 * fusionnés. Sinon on passe la main au modèle de langage.
 */
export function plausibleMenus(menus: DatedMenu[], today: string, maxLength = 250): boolean {
  return (
    menus.length > 0 &&
    menus.every(
      (m) => m.text.length <= maxLength && m.date >= addDays(today, -60) && m.date <= addDays(today, 180),
    )
  );
}

const realDate = (d: string) => {
  const t = Date.parse(`${d}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d;
};

/**
 * Menus prêts à enregistrer : dates réelles dans la fenêtre de `plausibleMenus`, un seul menu par jour (deux
 * entrées du même jour, plat normal et plat de remplacement, sont fusionnées), triés. Une date en double ferait
 * échouer l'enregistrement (`on conflict` ne touche pas deux fois la même ligne).
 */
export function cleanMenus(menus: DatedMenu[], today: string): DatedMenu[] {
  const byDate = new Map<string, string[]>();
  for (const m of menus) {
    const text = m.text.trim();
    if (!text || !realDate(m.date) || m.date < addDays(today, -60) || m.date > addDays(today, 180)) continue;
    const texts = byDate.get(m.date) ?? [];
    if (!texts.includes(text)) texts.push(text);
    byDate.set(m.date, texts);
  }
  return [...byDate]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, texts]) => ({ date, text: texts.join(", ").slice(0, 300) }));
}

/** Plats avec de la viande (le poisson reste) : pour un enfant qui mange « sans viande » à la cantine. */
const MEAT_RE =
  /(?<!\p{L})(b(œ|oe)uf|porc|poulet|dinde|veau|agneau|mouton|canard|lapin|jambon|saucisses?|saucisson|merguez|chipolatas?|lardons?|knacks?|viande|volaille|cordon bleu|con carne|kebab|chorizo|nuggets? de poulet|steak hach[ée])(?!\p{L})/iu;

/**
 * Menu du jour sans les plats de viande (l'autre plat proposé reste) ; inchangé s'il ne resterait rien.
 * Les plats sont séparés par une virgule suivie d'une majuscule : « sauce oignon, cornichon » reste un seul plat.
 */
export function withoutMeat(text: string): string {
  const kept = text.split(/,\s+(?=\p{Lu})/u).filter((d) => !MEAT_RE.test(d));
  return kept.length ? kept.join(", ") : text;
}

/** Plats d'un menu du jour (virgule suivie d'une majuscule, comme `withoutMeat`). */
export const dishesOf = (text: string) =>
  text
    .split(/,\s+(?=\p{Lu})/u)
    .map((d) => d.trim())
    .filter(Boolean);

/** Entrées habituelles de cantine (crudités, soupes, charcuterie froide…). */
const STARTER_RE =
  /(?<!\p{L})(salade|soupe|potage|velout[ée]|crudit[ée]s?|carottes? r[âa]p[ée]es?|radis|betteraves?|c[ée]leri|taboul[ée]|jus|pamplemousse|pomelo|melon|concombre|tomates?|endives?|choux?|coleslaw|vinaigrette|r[ée]moulade|mac[ée]doine|avocat|rillettes|saucisson|p[âa]t[ée]|terrine|œuf dur mayo|oeuf dur mayo|surimi|lentilles? en salade|entr[ée]e)(?!\p{L})/iu;
/** Laitages et desserts (fromages compris : « fromage ou dessert »). */
const DESSERT_RE =
  /(?<!\p{L})(fruits?|compote|coupelle|yaourt|fromage|petit suisse|gâteau|gateau|cake|moelleux|li[ée]geois|dessert|cr[èe]me|flan|madeleine|muffin|brownie|tarte|mousse|pommes?(?! de terre)|poires?|cl[ée]mentines?|bananes?|kiwi|orange|[ée]clair|glace|riz au lait|semoule au lait|cookie|biscuit|brisures?|spéculoos|sp[ée]culoos|coulommiers|camembert|tomme|brie|cantal|saint[- ]nectaire|mimolette|comt[ée]|b[ûu]che|fourme|pont[- ]l'[ée]v[êe]que|edam|gouda|chanteneige|saint[- ]m[ôo]ret|vache qui rit|kiri|babybel|petit mou?l[ée]|carr[ée] de l'est|munster|reblochon)(?!\p{L})/iu;

export type CanteenCourses = { starter: string[]; main: string[]; dessert: string[] };

/**
 * Entrée, plat et dessert d'un menu de cantine : les premières lignes sont l'entrée si elles en ont l'air, les dernières lignes
 * qui ressemblent à un laitage ou un dessert forment le dessert, le reste est le plat (plat de remplacement et
 * accompagnement compris). Un plat seul reste un plat.
 */
export function canteenCourses(text: string): CanteenCourses {
  const dishes = dishesOf(text);
  if (dishes.length < 2) return { starter: [], main: dishes, dessert: [] };
  // Entrée : 1 ou 2 premières lignes (entrée de remplacement) ; dessert : les dernières lignes, lues depuis la fin.
  let start = 0;
  while (start < 2 && start < dishes.length - 1 && STARTER_RE.test(dishes[start]!)) start++;
  let end = dishes.length;
  while (end > start && DESSERT_RE.test(dishes[end - 1]!)) end--;
  return { starter: dishes.slice(0, start), main: dishes.slice(start, end), dessert: dishes.slice(end) };
}
