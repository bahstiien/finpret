import { engineFr } from "@/i18n/engine";
import type { Cake, Main, Simple, Soup } from "./catalog/schema";
import type { Equipment } from "./types";

/**
 * Appareils absents du foyer : les consignes sont réécrites avec ce qu'il a (four au lieu de l'air fryer, casserole et
 * mixeur plongeant au lieu du blender chauffant…). Quand rien ne remplace l'appareil (four, de quoi mixer), la recette
 * est signalée par `missing` : `createEnv` l'écarte des choix, mais elle reste lisible dans un menu déjà créé.
 */
export type Missing = "oven" | "mixing";

/** Temps repris du catalogue et convertis (à relire par un cuisinier) : four = air fryer × 1,4 ; feu doux = micro-ondes × 2. */
export const OVEN_FACTOR = 1.4;
export const STOVE_FACTOR = 2;
/** Minutes de travail pour mixer dans la casserole, ajoutées quand le blender chauffant cuisait et mixait seul. */
const MIX_MIN = 3;

type Block = Main["blocks"][number];
type Recipe = Main | Soup | Simple | Cake;

const TIME = "(?:\\d+(?: à \\d+)? min(?: 30)? )?";
const TAIL =
  "(?: \\d+(?: à \\d+)? min)?(?: dans un plat couvert)?(?: à \\d+ °C)?(?: à puissance moyenne)?(?: par part)?(?: pour (?:regratiner|garder|retrouver)[^.,()]*)?";
const DEVICE = { airfryer: "(?:à|dans) l'air ?fryer", four: "au four", micro: "au micro-ondes" } as const;

const times = (text: string, factor: number) =>
  text.replace(/(\d+)(?: à (\d+))? min( 30)?/g, (_, a: string, b?: string, half?: string) => {
    const f = (n: string) => Math.round((Number(n) + (half ? 0.5 : 0)) * factor);
    return `${f(a)}${b ? ` à ${f(b)}` : ""} min`;
  });

// Compilées une fois : le catalogue entier est adapté à chaque page.
const ALTERNATIVES = Object.fromEntries(
  Object.entries(DEVICE).map(([k, d]) => [
    k,
    {
      device: new RegExp(d, "i"),
      aside: new RegExp(`\\s*\\(ou ${TIME}${d}${TAIL}\\)`, "gi"),
      after: new RegExp(`,? ou ${TIME}${d}${TAIL}`, "gi"),
      before: new RegExp(`(${TIME})${d}${TAIL},? ou (?=(\\d)|à |au |dans )`, "gi"),
    },
  ]),
) as Record<keyof typeof DEVICE, Record<"device" | "aside" | "after" | "before", RegExp>>;
const MICRO = new RegExp(
  `(${TIME})au micro-ondes(?: dans un (?:plat|bol) couvert)?(?: à puissance moyenne)?(?:, couvert)?`,
  "g",
);
/** Textes à réécrire ; les autres (la plupart) ne citent aucun appareil. */
const MENTIONS = /air ?fryer|panier|micro-?ondes|robot|vitesse|blender|mix|fournée|\bfour\b/i;

/** « au four ou 3 min au micro-ondes » : quand la consigne laisse le choix, l'appareil absent disparaît. */
function dropAlternative(text: string, device: keyof typeof DEVICE, factor: number): string {
  const re = ALTERNATIVES[device];
  if (!re.device.test(text)) return text;
  return text
    .replace(re.aside, "")
    .replace(re.after, "")
    .replace(
      re.before,
      (_, time: string, ownTime?: string) => (ownTime ? "" : times(time, factor)),
    );
}

/** Phrases d'une consigne (sans couper après « c.s. »). */
const sentences = (text: string) => text.split(/(?<=[.!])\s+(?=[A-ZÀ-ÖŒ])/);
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Air fryer → four. `all` : étape d'air fryer, dont chaque phrase parle de cette cuisson. */
function toOven(text: string, all: boolean): string {
  return sentences(text)
    .filter((s) => !/^Fais 2 fournées si le panier/.test(s))
    .map((s) => {
      if (!all && !/air ?fryer/i.test(s)) return s;
      return times(s, OVEN_FACTOR)
        .replace(/(?:à|dans) l'air ?fryer/g, "au four")
        .replace(/Air ?fryer/g, "Au four")
        .replace(/air ?fryer/g, "enfourne")
        .replace(/ \(2 fournées si besoin\)/, "")
        .replace(/,? en (?:2|plusieurs) fournées(?: si besoin)?(,?)/, (_, comma: string, at: number, whole: string) =>
          whole[at] === "," ? comma : "",
        )
        .replace(/en secouant(?: le panier)?(?: à mi-cuisson| 2 fois)?/, "en remuant à mi-cuisson");
    })
    .join(" ");
}

const toStove = (text: string) => sentences(text).map(stoveSentence).join(" ");
function stoveSentence(text: string): string {
  const melts = /fais fondre \{(?:chocolat|beurre)\}/i.test(text);
  return text
    .replace("dans un bol couvert,", "dans une casserole,")
    .replace(/(\d+ s) au micro-ondes/g, "$1 à la poêle")
    .replace(
      MICRO,
      (_, time: string, at: number, whole: string) => {
        const water = /au micro-ondes[^.,]*,? avec /.test(whole.slice(at)) ? "," : ", avec un fond d'eau";
        return times(time, STOVE_FACTOR) + (melts ? "au bain-marie" : `à feu doux, à couvert${water}`);
      },
    );
}

function byHand(text: string): string {
  return text
    .replace(/mets-les dans le robot(?: pâtissier)? avec la feuille/, "mets-les dans un saladier")
    .replace(/dans le robot(?: pâtissier)? avec la feuille et/, "dans un saladier avec")
    .replace(/, mélange 1 min à vitesse lente/, ", écrase au presse-purée")
    .replace(/(?:Mélange )?1 min à vitesse lente/, "Écrase au presse-purée")
    .replace(/au robot(?: pâtissier)?(?: avec la feuille et| avec)/, "au presse-purée avec")
    .replace(/Au robot(?: pâtissier)?(?: avec la feuille)?,/, "À la main,")
    .replace(/^Robot(?: pâtissier)? avec la feuille : pommes/, "Dans un saladier : pommes")
    .replace(/Robot(?: pâtissier)? avec la feuille :/, "Dans un saladier, à la cuillère en bois :")
    .replace(/Robot(?: pâtissier)? avec le fouet :/, "Dans un saladier, au fouet :")
    .replace(/, (\d+ s) à vitesse lente/, " et mélange $1")
    // Pétrissage à la main : deux fois plus long qu'au crochet.
    .replace(/Robot(?: pâtissier)? avec le crochet :(.*)Pétris 5 min/, "À la main :$1Pétris 10 min");
}

/** Pâte liquide (clafoutis, crêpes, far) : un fouet suffit. */
const whisked = (text: string) =>
  /^Au blender : .*\{lait\}.*\{farine\}|^Au blender : .*\{farine\}.*\{(?:lait|oeufs)\}/.test(text)
    ? text.replace("Au blender :", "Au fouet, dans un saladier :").replace(/, 20 s\b/, ", jusqu'à une pâte lisse")
    : text;

/** Soupes cuites en deux fournées de blender : tout tient dans une casserole. */
const HALVES: [RegExp, string][] = [
  [/la moitié de la butternut, de l'oignon et des lentilles/, "la butternut, l'oignon et les lentilles"],
  [/la moitié des carottes, de l'oignon et des lentilles/, "les carottes, l'oignon et les lentilles"],
  [/la moitié des légumes et des haricots/, "les légumes et les haricots"],
  [/la moitié du chou-fleur et de l'oignon, la moitié de/, "le chou-fleur, l'oignon,"],
  [/la moitié du potimarron et de l'oignon/, "le potimarron et l'oignon"],
];

/** Blender chauffant → casserole : la cuisson seule, le mixage vient dans une étape à part. */
function toPot(text: string, passive: number): string {
  const half = HALVES.find(([re]) => re.test(text));
  const whole = half
    ? text
        .replace(half[0], half[1])
        .replace("1 c.c. de cumin", "2 c.c. de cumin")
        .replace("½ cube de bouillon", "1 cube de bouillon")
    : text;
  return sentences(whole)
    .filter((s) => !/^Fais 2 fournées si le bol/.test(s))
    .map((s) =>
      /^(?:Lance le p|P)rogramme soupe veloutée/.test(s)
        ? `Cuis ${passive} min à petits bouillons, à couvert.`
        : s
            .replace("Dans le blender chauffant", "Dans une grande casserole")
            .replace(/jusqu'au trait(?: maximum)?/, "à hauteur")
            .replace(/Lance une cuisson de (\d+ min)[^.]*/, "Cuis $1 à couvert"),
    )
    .join(" ");
}

/** Mixage partiel (« mixe la moitié », « grossièrement ») : un presse-purée suffit. */
const partlyMixed = (text: string) =>
  text
    .replace(/mixe(?= (?:la moitié|un tiers|grossièrement))([^.]*) au mixeur plongeant/i, "écrase$1 au presse-purée")
    .replace(/mixe(?= (?:la moitié|un tiers|grossièrement))/i, "écrase");

const toStickMixer = (text: string) =>
  text
    .replace(/,[^,.]*une fournée de blender par soir/, "")
    .replace(/(mixée?) au blender(?! chauffant)/, "$1")
    .replace(/au blender chauffant/g, "à la casserole")
    .replace(/Au blender, sans chauffer/, "Au mixeur plongeant, sans chauffer")
    .replace(/Au blender/g, "Au mixeur plongeant")
    .replace(/au blender/g, "au mixeur plongeant");

/** Ni mixeur ni blender : consigne de repli pour un menu déjà créé (la recette n'est plus proposée ensuite). */
const mashed = (text: string) =>
  text
    .replace(/, par impulsions/, "")
    .replace(/Au mixeur plongeant/g, "Au presse-purée")
    .replace(/au mixeur plongeant/g, "au presse-purée")
    .replace(/(?<!ne )\bmixe/g, "écrase")
    .replace(/(?<!Ne )\bMixe/g, "Écrase")
    .replace(/\bmixé/g, "écrasé");

const MIXES = /(?<!ne )\bmix(?!te)/i;
const BAKES = /\b(?:au|le|du) four\b|enfourn|\bgril\b/i;

function adapter(eq: Equipment) {
  const mixing = eq.mixer || eq.blender;
  const oven = eq.ovenRacks > 0;
  const text = (s: string, mode?: string): string => {
    // Une étape d'air fryer peut n'en citer que le temps.
    if (mode !== "airfryer" && !MENTIONS.test(s)) return s;
    let x = s;
    if (!eq.airfryer) x = toOven(dropAlternative(x, "airfryer", OVEN_FACTOR), mode === "airfryer");
    if (!oven) x = dropAlternative(x, "four", 1);
    if (!eq.microwave) x = toStove(dropAlternative(x, "micro", STOVE_FACTOR));
    if (!eq.standMixer) x = byHand(x);
    if (!eq.blender) x = toStickMixer(whisked(x));
    if (!eq.mixer) {
      x = x.replace(/ N'utilise pas le mixeur plongeant[^.]*\./, "");
      if (eq.blender) x = x.replace(/au mixeur plongeant/g, "au blender").replace(/Au mixeur plongeant/g, "Au blender");
      else x = sentences(partlyMixed(x.replace("Sauce au mixeur plongeant :", "Sauce au fouet :"))).map(capital).join(" ");
    }
    return capital(x);
  };
  const missing = (texts: readonly string[], modes: readonly string[] = []): Missing | null => {
    if (!oven && (modes.includes("four") || texts.some((x) => BAKES.test(x)))) return "oven";
    if (!mixing && texts.some((x) => MIXES.test(x))) return "mixing";
    return null;
  };
  return { text, missing, last: mixing ? (s: string) => s : mashed };
}

function adaptBlocks(blocks: readonly Block[], eq: Equipment, text: (s: string, mode?: string) => string): Block[] {
  const out: Block[] = [];
  blocks.forEach((b, i) => {
    const all = b.a.join(" ");
    let next: Block = { ...b };
    let a = b.a;
    if (b.mode === "airfryer" && !eq.airfryer) {
      // Deux fournées dans le panier, une seule au four.
      const batches = /en 2 fournées,/.test(all) ? 2 : 1;
      next = { ...next, mode: "four", passive: Math.round((b.passive * OVEN_FACTOR) / batches) };
    } else if (b.mode === "micro" && !eq.microwave) {
      next = { ...next, mode: "feu", passive: Math.round(b.passive * STOVE_FACTOR) };
    } else if (b.mode === "robot" && !eq.standMixer) {
      next = { ...next, mode: "plan" };
    } else if (b.mode === "blender" && !eq.blender) {
      if (/blender chauffant/.test(all)) {
        next = { ...next, mode: "feu" };
        a = a.map((x) => toPot(x, b.passive));
      } else if (/première fournée/.test(all)) {
        // La seconde fournée n'a plus lieu d'être : il reste à mixer, puis à finir la soupe.
        next = { ...next, mode: "mixeur", active: MIX_MIN, passive: 0 };
        a = [
          engineFr.appliances.mix,
          ...a
            .map((x) => x.replace(/^Verse la première fournée[^.]*\.(?: Recommence[^.]*\.)? ?/, ""))
            .filter(Boolean),
        ];
      } else next = { ...next, mode: "mixeur" };
    }
    out.push({ ...next, a: a.map((x) => text(x, b.mode)) });
    if (
      b.mode === "blender" &&
      next.mode === "feu" &&
      !blocks.slice(i + 1).some((x) => x.mode === "mixeur" || x.mode === "blender")
    )
      out.push({ mode: "mixeur", active: MIX_MIN, passive: 0, a: [text(engineFr.appliances.mix)] });
  });
  return eq.mixer ? out : out.map((b) => (b.mode === "mixeur" ? { ...b, mode: eq.blender ? "blender" : "plan" } : b));
}

/** Recette telle que ce foyer peut la cuisiner ; `missing` : appareil indispensable qu'il n'a pas. */
export function adaptRecipe<R extends Recipe>(recipe: R, eq: Equipment): { recipe: R; missing: Missing | null } {
  const { text, missing: missingIn, last } = adapter(eq);
  const r = { ...recipe } as R & Partial<Main> & Partial<Simple> & Partial<Cake>;
  const list = (xs: readonly string[]) => xs.map((x) => text(x));
  r.n = text(r.n);
  for (const k of ["s", "d", "jj", "kid"] as const) if (r[k]) r[k] = text(r[k]);
  if (r.prep) r.prep = list(r.prep);
  if (r.steps) r.steps = list(r.steps);
  if (r.sv) r.sv = r.sv.map((v) => ({ ...v, prep: list(v.prep) }));
  if (r.blocks) r.blocks = adaptBlocks(r.blocks, eq, text);

  const missing = missingIn(
    [
      ...(r.prep ?? []),
      ...(r.steps ?? []),
      ...(r.blocks ?? []).flatMap((b) => b.a),
      ...(r.sv ?? []).flatMap((v) => v.prep),
      r.jj ?? "",
    ],
    r.blocks?.map((b) => b.mode),
  );
  if (missing === "oven") {
    const note = engineFr.appliances.needsOven;
    if (r.prep) r.prep = [note, ...r.prep];
    else if (r.steps) r.steps = [note, ...r.steps];
  }
  if (missing) {
    r.n = last(r.n);
    for (const k of ["d", "jj", "kid"] as const) if (r[k]) r[k] = last(r[k]);
    if (r.prep) r.prep = r.prep.map(last);
    if (r.steps) r.steps = r.steps.map(last);
    if (r.sv) r.sv = r.sv.map((v) => ({ ...v, prep: v.prep.map(last) }));
    if (r.blocks) r.blocks = r.blocks.map((b) => ({ ...b, a: b.a.map(last) }));
  }
  return { recipe: r, missing };
}

/** Texte libre (petits-déjeuners) : null s'il demande un appareil sans remplaçant. */
export function adaptFreeText(s: string, eq: Equipment): string | null {
  const { text, missing } = adapter(eq);
  const x = text(s);
  return missing([x]) ? null : x;
}
