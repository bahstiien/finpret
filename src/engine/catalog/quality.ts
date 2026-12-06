/**
 * Contrôle qualité du catalogue (`pnpm qualite`) : signale les données suspectes des recettes du seed.
 * Complète `validateSeed` (qui bloque le seed) par des heuristiques : rien ici n'empêche l'import.
 */
import { equipmentOf } from "../equipment";
import { allIngredientKeys, ANIMAL_PROTEIN, breakfastId } from "./derive";
import type { Seed } from "./schema";

export type Severity = "critique" | "majeur" | "mineur";
export type Finding = { sev: Severity; cat: string; id: string; msg: string };

type AnyRecipe = {
  id: string;
  n: string;
  d?: string;
  p?: string;
  ing: Record<string, number>;
  sv?: { m: number[]; l: string; ing: Record<string, number>; prep: string[] }[];
  months?: number[];
  m?: number[];
  oven?: boolean;
  prepMin?: number;
  prep?: string[];
  blocks?: { mode: string; active: number; passive: number; a: string[] }[];
  steps?: string[];
  jj?: string;
  box?: string;
  tm?: string;
};
type Kind = "plat" | "soupe" | "soir simple" | "goûter";

export const CATEGORIES = [
  "quantités",
  "unités",
  "prix",
  "étapes",
  "temps",
  "doublons",
  "régime / saison",
  "photos",
  "matériel",
] as const;

// Saisons courtes (mois de pleine récolte en France, marge comprise ; petits pois et fèves exclus : surgelés). shortcut: liste tenue à la main, à remplacer
// par un champ `months` des ingrédients si le catalogue en gagne un.
export const PRODUCE_SEASON: Record<string, number[]> = {
  asperges: [3, 4, 5, 6],
  fraises: [4, 5, 6, 7, 8],
  cerises: [5, 6, 7],
  rhubarbe: [4, 5, 6, 7],
  abricots: [6, 7, 8],
  peche: [6, 7, 8, 9],
  melon: [6, 7, 8, 9],
  pasteque: [6, 7, 8, 9],
  myrtilles: [6, 7, 8, 9],
  prunes: [7, 8, 9],
  figues: [7, 8, 9, 10],
  raisin: [8, 9, 10, 11],
  chataigne: [10, 11, 12, 1],
  potimarron: [9, 10, 11, 12, 1, 2],
  butternut: [9, 10, 11, 12, 1, 2, 3],
  topinambour: [10, 11, 12, 1, 2, 3],
  panais: [10, 11, 12, 1, 2, 3],
};

// Mots du nom ou de la description → clés d'ingrédients attendues.
const NAME_PROTEINS: [RegExp, string[]][] = [
  [/\bpoulet\b/, ["poulet", "cuisse"]],
  [/\bdinde\b/, ["dinde"]],
  [/\b(b(œ|oe)uf|bourguignon)\b/, ["boeuf", "paleron", "steak", "fauxfilet"]],
  [/\bagneau\b/, ["agneau"]],
  [/\bveau\b/, ["veau"]],
  [/\bporc\b/, ["echine", "saucisse", "lardons", "jambon"]],
  [/\blardons?\b/, ["lardons"]],
  [/\bchorizo\b/, ["chorizo"]],
  [/\bsaumon\b/, ["saumon", "saumonfume"]],
  [/\bcabillaud\b/, ["cabillaud", "poissonblanc"]],
  [/\bthon\b/, ["thon"]],
  [/\bcrevettes?\b/, ["crevettes"]],
  [/\bmoules\b/, ["moules"]],
  [/\bsardines?\b/, ["sardines"]],
  [/\bmaquereaux?\b/, ["maquereau"]],
];
const VEGGIE_WORDS = /\b(v[ée]g[ée]tarien(ne)?s?|veggie|sans viande|vegan|v[ée]gane?)\b/;
const VEGGIE_FALSE = /\b(steak|saucisse|bolognaise|burger|hach[ée])s? v[ée]g/; // « steak végétal » : pas une contradiction

// Seuils de quantité pour 4 portions adultes.
const UNIT_MAX: Record<string, number> = { pc: 24, cs: 12, cc: 8, boite: 6, g: 2000, ml: 1500 };

// Constats relus le 2026-12-06 et jugés corrects : on ne les signale plus. Ajouter ici un constat vérifié.
// Quantités `recette:ingrédient` propres au plat (pollo al ajillo, mujaddara, tarta de Santiago, pâte à beignets…).
export const REVIEWED_QTY = new Set([
  "x3_pollo_ajillo:ail",
  "x3_pdt_couches_harissa_poischiches:ail",
  "x3_brunsli:amande",
  "x3_g_amaretti:amande",
  "x3_g_orange_entiere:amande",
  "x3_torta_caprese:amande",
  "x3_tarta_santiago:amande",
  "x3_tarta_santiago:beurre",
  "g_tartepommes:beurre",
  "x3_clafoutis_figues:beurre",
  "x3_carottes_harissa_lentilles_semoule:carotte",
  "x3_salade_carottes_roties_poulet:carotte",
  "x4_veloute_carottes_coco:carotte",
  "x3_g_tarte_citron:citron",
  "x3_steak_echalote_frites:echalote",
  "au_okonomiyaki:farine",
  "hv_okonomiyaki:farine",
  "okonomiyaki:farine",
  "x3_beignets_crevettes_mais_riz:farine",
  "x3_croquetas_jambon:farine",
  "x3_galettes_mais_feta_haricots:farine",
  "x3_gnocchis_maison_ragout_boeuf:farine",
  "x2_an_cake_sale_jambon_olives:farine",
  "x3_cheesecake_cerises:farine",
  "x_g_fondant_chocolat:farine",
  "x3_aubergines_anchois_lentilles:huile",
  "x3_chou_roti_parmesan_oeufs:huile",
  "x3_escalivada_poischiches:huile",
  "x3_puree_haricots_muhammara_boulettes:huile",
  "x3_salmorejo:huile",
  "x3_saumon_salsa_pignons_riz:huile",
  "x3_aubergines_yaourt_curry_riz:huile",
  "x3_celerirave_roti_cuisses_poulet:huile",
  "x3_gambas_patatas_bravas:huile",
  "x3_salade_choufleur_lentilles_grenade:huile",
  "x4_hf_echine_chimichurri:huile",
  "x3_cabillaud_puree_huile_olive:huile",
  "x3_tomates_panees_haricots_thon:huile",
  "x3_g_riz_caramel:lait",
  "x3_g_digestives_chocolat:lait",
  "au_mujaddara:oignon",
  "hv_mujaddara:oignon",
  "x2_an_boeuf_mironton:oignon",
  "x2_an_poulet_oignons_caramelises_citron:oignon",
  "x3_soupe_oignon_gratinee:oignon",
  "x4_pates_genovese:oignon",
  "harira:patescompletes",
]);
// Paires de recettes proches mais distinctes (viande / lentilles, tarte fine / tatin, cookies / pancakes…).
export const REVIEWED_PAIRS = new Set([
  "bolognaise/bolo_lentilles",
  "c_muffins/x3_g_pancakes_fruits_rouges",
  "g_tartepommes/x3_tatin_pommes",
  "poulet_roti/pr_poulet_asperges",
  "x_pates_citron_ricotta/x4_pates_ricotta_jambon_petitspois",
  "x3_g_cake_chocolat_noisette/x3_g_financiers_noisette",
  "x3_g_cookies_chocolat/x3_g_cookies_double_chocolat",
  "x3_g_cookies_chocolat/x3_g_pancakes_pepites",
  "x3_g_madeleines_chocolat/x3_g_crinkles",
  // Vrai doublon, gardé : le retirer décale le tirage de l'exemple de la landing (landing-example.test.ts).
  "g_brioche/x_g_brioche_tressee",
]);

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/œ/g, "oe")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const STOP = new Set([
  "de",
  "du",
  "des",
  "la",
  "le",
  "les",
  "et",
  "a",
  "au",
  "aux",
  "en",
  "l",
  "d",
  "sauce",
  "facon",
]);
const tokens = (s: string) =>
  new Set(
    norm(s)
      .split(" ")
      .filter((t) => t.length > 1 && !STOP.has(t)),
  );
const jaccard = (a: Set<string>, b: Set<string>) => {
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  const union = a.size + b.size - inter;
  return union ? inter / union : 0;
};
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
};
export const slugOf = (id: string) =>
  id
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Durée maximale citée dans un texte, en minutes (« 30 à 35 min » → 35, « 1 h 30 » → 90). Ignore « toutes les N min ». */
export function minutesIn(text: string): number[] {
  const out: number[] = [];
  const t = text.replace(/toutes les \d+ ?(min|minutes)/g, "");
  const re =
    /(\d+(?:[.,]\d+)?)(?:\s*(?:à|-)\s*(\d+(?:[.,]\d+)?))?\s*(h|heures?|min|minutes?)\b(?:\s*(\d+))?/g;
  for (const m of t.matchAll(re)) {
    const v = parseFloat((m[2] ?? m[1]!).replace(",", "."));
    out.push(m[3]!.startsWith("h") ? v * 60 + (m[4] ? +m[4] : 0) : v);
  }
  return out;
}

/** « 1 h 15 », « 45 min », « 2 h » → minutes ; null si illisible. */
export function parseDuration(tm: string | undefined): number | null {
  if (!tm) return null;
  const all = minutesIn(tm);
  return all.length ? Math.max(...all) : null;
}

export function checkQuality(seed: Seed, photos: Record<string, string>, photoFiles: Set<string>): Finding[] {
  const out: Finding[] = [];
  const add = (sev: Severity, cat: string, id: string, msg: string) => out.push({ sev, cat, id, msg });
  const ingredients = seed.ingredients;
  const prices = seed.prices.prices as Record<string, (typeof seed.prices.prices)[string] | null>;

  const all: { kind: Kind; r: AnyRecipe }[] = [
    ...seed.mains.map((r) => ({ kind: "plat" as const, r: r as AnyRecipe })),
    ...seed.soups.map((r) => ({ kind: "soupe" as const, r: r as AnyRecipe })),
    ...seed.simples.map((r) => ({ kind: "soir simple" as const, r: r as AnyRecipe })),
    ...seed.cakes.map((r) => ({ kind: "goûter" as const, r: r as AnyRecipe })),
  ];
  const textsOf = (r: AnyRecipe) => [
    ...(r.prep ?? []),
    ...(r.steps ?? []),
    ...(r.blocks ?? []).flatMap((b) => b.a),
    ...(r.sv ?? []).flatMap((v) => v.prep),
    ...(r.jj ? [r.jj] : []),
  ];
  const ingOf = (r: AnyRecipe) => {
    const ing = { ...r.ing };
    for (const v of r.sv ?? []) Object.assign(ing, v.ing);
    return ing;
  };

  // ---- Quantités et unités
  // Médiane de chaque ingrédient, par échelle : plats/soupes/soirs simples (4 portions) d'un côté, goûters de l'autre.
  const qty = new Map<string, number[]>();
  for (const { kind, r } of all)
    for (const [k, q] of Object.entries(ingOf(r))) {
      const key = `${kind === "goûter" ? "g" : "r"}:${k}`;
      qty.set(key, [...(qty.get(key) ?? []), q]);
    }
  for (const { kind, r } of all) {
    const scale = kind === "goûter" ? "g" : "r";
    for (const [k, q] of Object.entries(ingOf(r))) {
      const g = ingredients[k];
      if (!g) continue; // déjà signalé par validateSeed
      if (!Number.isFinite(q) || q <= 0) {
        add("critique", "quantités", r.id, `${k} : quantité ${q}`);
        continue;
      }
      if (q > UNIT_MAX[g.u]!)
        add("majeur", "unités", r.id, `${k} : ${q} ${g.u} pour 4 portions (unité « ${g.u} » ?)`);
      if (g.u === "g" && q < 5 && g.c !== "base")
        add("majeur", "unités", r.id, `${k} : ${q} g, trop peu pour des grammes (pièce ou cuillère ?)`);
      if (g.u === "pc" && !g.half && !Number.isInteger(q))
        add(
          "mineur",
          "quantités",
          r.id,
          `${k} : ${q} pièce(s) sans demi-unité autorisée, affiché ${Math.max(1, Math.round(q))}`,
        );
      if (g.u === "boite" && !Number.isInteger(q) && q % 0.5 !== 0)
        add("mineur", "quantités", r.id, `${k} : ${q} boîte(s)`);
      const sample = qty.get(`${scale}:${k}`)!;
      if (sample.length >= 6 && !REVIEWED_QTY.has(`${r.id}:${k}`)) {
        const med = median(sample);
        const ratio = q / med;
        if (ratio >= 4 || ratio <= 0.2)
          add(
            ratio >= 8 || ratio <= 0.1 ? "majeur" : "mineur",
            "quantités",
            r.id,
            `${k} : ${q} ${g.u} contre ${med} ${g.u} en médiane (×${ratio.toFixed(2)})`,
          );
      }
    }
    // Macros : kcal ≈ 4 P + 4 G + 9 L.
    if (r.m && r.m.length >= 4) {
      const [kcal, p, c, f] = r.m as [number, number, number, number];
      const est = 4 * p + 4 * c + 9 * f;
      const gap = Math.abs(est - kcal) / kcal;
      if (gap > 0.25)
        add(
          gap > 0.5 ? "majeur" : "mineur",
          "quantités",
          r.id,
          `macros : ${kcal} kcal annoncées, ${Math.round(est)} d'après P/G/L`,
        );
      if (kind !== "goûter" && (kcal < 200 || kcal > 1100))
        add("mineur", "quantités", r.id, `macros : ${kcal} kcal par portion adulte`);
    }
    // Unité écrite après un placeholder qui l'affiche déjà : « {poulet} g » → « 500 g g ».
    for (const t of textsOf(r))
      for (const m of t.matchAll(/\{(\w+)\}\s*(g|kg|ml|cl|l|c\.\s?[sc]\.?|cuill)(?=[\s.,;)]|$)/g))
        add("majeur", "unités", r.id, `unité en double après {${m[1]}} : « ${m[0]} »`);
  }

  // ---- Prix
  const used = new Set(all.flatMap(({ r }) => allIngredientKeys(r)));
  for (const k of used) {
    if (!ingredients[k]) continue;
    const price = prices[k];
    if (!price) add("majeur", "prix", k, `ingrédient utilisé sans prix de référence (${ingredients[k]!.l})`);
  }
  for (const [k, price] of Object.entries(prices)) {
    const g = ingredients[k];
    if (!price || !g) continue;
    if (price.per === "kg" || price.per === "l") {
      if (price.p < 0.4 || price.p > 80)
        add("majeur", "prix", k, `${price.p} €/${price.per} : invraisemblable`);
    } else if (price.p > 10 || price.p < 0.01)
      add("mineur", "prix", k, `${price.p} €/${price.per} : à vérifier`);
    // Prix au kilo recalculé depuis le paquet.
    const pack = price.pack?.match(/^(?:(\d+)\s*x\s*)?(\d+(?:[.,]\d+)?)\s*(kg|g|l|cl|ml)$/i);
    if (pack && price.packPrice && (price.per === "kg" || price.per === "l")) {
      const n = pack[1] ? +pack[1] : 1;
      const v = parseFloat(pack[2]!.replace(",", "."));
      const unit = pack[3]!.toLowerCase();
      const base = n * v * ({ kg: 1, g: 0.001, l: 1, cl: 0.01, ml: 0.001 } as Record<string, number>)[unit]!;
      const expected = price.packPrice / base;
      if (Math.abs(expected - price.p) / price.p > 0.1)
        add(
          "majeur",
          "prix",
          k,
          `${price.p} €/${price.per} mais ${price.packPrice} € les ${price.pack} = ${expected.toFixed(2)} €/${price.per}`,
        );
    }
    // Produit retenu sans mot commun avec le libellé : mapping à vérifier.
    if (price.product) {
      const a = new Set([...tokens(g.l)].map((t) => t.slice(0, 5)));
      const b = new Set([...tokens(price.product), ...tokens(k)].map((t) => t.slice(0, 5)));
      if (![...a].some((t) => b.has(t)))
        add("mineur", "prix", k, `produit « ${price.product} » pour « ${g.l} » : correspondance à vérifier`);
    }
  }

  // ---- Étapes et temps
  for (const { kind, r } of all) {
    const texts = textsOf(r);
    if (!texts.length) add("critique", "étapes", r.id, "aucune étape");
    const seen = new Map<string, number>();
    for (const t of texts) {
      if (!t.trim()) add("critique", "étapes", r.id, "étape vide");
      else if (t.trim().length < 10) add("mineur", "étapes", r.id, `étape très courte : « ${t} »`);
      const n = norm(t);
      seen.set(n, (seen.get(n) ?? 0) + 1);
    }
    for (const [t, c] of seen)
      if (c > 1 && t) add("majeur", "étapes", r.id, `étape répétée ${c} fois : « ${t.slice(0, 60)}… »`);
    for (const b of r.blocks ?? [])
      if (!b.a.length) add("critique", "étapes", r.id, `bloc ${b.mode} sans texte`);
    // Ingrédient acheté jamais cité dans les étapes (ni placeholder ni nom) : oublié à la cuisson ?
    const text = norm(texts.join(" "));
    const mentioned = new Set([...texts.join(" ").matchAll(/\{(\w+)\}/g)].map((m) => m[1]!));
    const forgotten = Object.keys(r.ing).filter((k) => {
      const g = ingredients[k];
      if (!g || g.c === "base" || mentioned.has(k)) return false;
      const words = [...tokens(g.l), ...(g.n ?? []).flatMap((x) => [...tokens(x)]), k].map((t) =>
        t.slice(0, 5),
      );
      return !words.some((w) => w.length > 2 && text.includes(w));
    });
    if (forgotten.length)
      add("mineur", "étapes", r.id, `ingrédient(s) jamais cité(s) dans les étapes : ${forgotten.join(", ")}`);

    if (r.blocks) {
      if (r.prepMin !== undefined && (r.prepMin <= 0 || r.prepMin > 60))
        add("majeur", "temps", r.id, `préparation de ${r.prepMin} min`);
      let active = r.prepMin ?? 0;
      for (const b of r.blocks) {
        active += b.active;
        if (b.active < 0 || b.passive < 0) add("critique", "temps", r.id, `bloc ${b.mode} : durée négative`);
        if (b.active + b.passive === 0) add("majeur", "temps", r.id, `bloc ${b.mode} : durée nulle`);
        const cited = Math.max(0, ...b.a.flatMap(minutesIn));
        if (cited > (b.active + b.passive) * 1.5 + 5)
          add(
            "majeur",
            "temps",
            r.id,
            `bloc ${b.mode} : ${cited} min citées pour ${b.active}+${b.passive} min prévues`,
          );
      }
      if (active > 90) add("majeur", "temps", r.id, `${active} min de travail actif en session`);
    }
    if (kind === "soir simple") {
      const total = (r.steps ?? []).flatMap(minutesIn).reduce((a, b) => a + b, 0);
      if (total > 75) add("mineur", "temps", r.id, `${total} min cumulées dans les étapes d'un soir simple`);
    }
    if (kind === "goûter") {
      const tm = parseDuration(r.tm);
      if (tm === null) add("majeur", "temps", r.id, `durée « ${r.tm} » illisible`);
      else {
        const longest = Math.max(0, ...(r.steps ?? []).flatMap(minutesIn));
        if (longest > tm)
          add("majeur", "temps", r.id, `durée affichée ${r.tm}, mais une étape cite ${longest} min`);
        if (tm < 5 || tm > 24 * 60) add("majeur", "temps", r.id, `durée affichée ${r.tm}`);
      }
    }
  }

  // ---- Doublons
  const byName = new Map<string, string[]>();
  for (const { r } of all) byName.set(norm(r.n), [...(byName.get(norm(r.n)) ?? []), r.id]);
  for (const [, ids] of byName)
    if (ids.length > 1) add("majeur", "doublons", ids.join(" / "), `même nom pour ${ids.length} recettes`);
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i]!;
      const b = all[j]!;
      if (a.kind !== b.kind || norm(a.r.n) === norm(b.r.n)) continue;
      if (REVIEWED_PAIRS.has(`${a.r.id}/${b.r.id}`) || REVIEWED_PAIRS.has(`${b.r.id}/${a.r.id}`)) continue;
      // Déclinaisons de saison (hv_/pr_/et_/au_) : jamais proposées le même mois, voulues.
      if (a.r.months && b.r.months && !a.r.months.some((m) => b.r.months!.includes(m))) continue;
      const ka = new Set(Object.keys(a.r.ing));
      const kb = new Set(Object.keys(b.r.ing));
      const ing = jaccard(ka, kb);
      const name = jaccard(tokens(a.r.n), tokens(b.r.n));
      if ((ing === 1 && name >= 0.3) || (ing >= 0.8 && name >= 0.5))
        add(
          "mineur",
          "doublons",
          `${a.r.id} / ${b.r.id}`,
          `quasi-doublon : « ${a.r.n} » et « ${b.r.n} » (ingrédients ${Math.round(ing * 100)} %, nom ${Math.round(name * 100)} %)`,
        );
    }

  // ---- Régime et saison
  for (const { kind, r } of all) {
    const keys = allIngredientKeys(r);
    const animal = keys.filter((k) => ANIMAL_PROTEIN[k]);
    const label = norm(`${r.n} ${r.d ?? ""}`);
    // Exception admise par validateSeed (soupe « veg » et tartines garnies, figée par la parité avec le prototype).
    if (r.p === "veg" && animal.length && kind !== "soupe")
      add("critique", "régime / saison", r.id, `marqué végétarien mais contient ${animal.join(", ")}`);
    if (VEGGIE_WORDS.test(label) && !VEGGIE_FALSE.test(label) && animal.length)
      add(
        "critique",
        "régime / saison",
        r.id,
        `nom ou description « végétarien / sans viande » mais contient ${animal.join(", ")}`,
      );
    const name = norm(r.n);
    for (const [re, expected] of NAME_PROTEINS)
      if (re.test(name) && !expected.some((k) => keys.includes(k)))
        add(
          "majeur",
          "régime / saison",
          r.id,
          `le nom cite « ${name.match(re)![0]} » sans ingrédient correspondant`,
        );
    if (
      kind !== "goûter" &&
      r.p &&
      r.p !== "veg" &&
      animal.length &&
      !animal.some((k) => ANIMAL_PROTEIN[k] === r.p)
    )
      add("majeur", "régime / saison", r.id, `protéine « ${r.p} » mais ingrédients ${animal.join(", ")}`);
    for (const k of Object.keys(r.ing)) {
      const season = PRODUCE_SEASON[k];
      if (!season || /surgel/i.test(textsOf(r).join(" "))) continue;
      if (r.months && !r.months.some((m) => season.includes(m)))
        add(
          "majeur",
          "régime / saison",
          r.id,
          `${k} hors saison sur tous les mois de la recette (${r.months.join(", ")})`,
        );
      else if (!r.months && !r.sv)
        add(
          "mineur",
          "régime / saison",
          r.id,
          `${k} (saison courte) dans une recette proposée toute l'année`,
        );
    }
    if (r.months && r.sv)
      for (const v of r.sv)
        if (!v.m.some((m) => r.months!.includes(m)))
          add("mineur", "régime / saison", r.id, `variante « ${v.l} » sur des mois hors de la recette`);
  }

  // ---- Photos
  const ids = new Set([
    ...all.map(({ r }) => slugOf(r.id)),
    ...seed.breakfasts.map((b) => slugOf(breakfastId(b.n))),
  ]);
  for (const { r } of all) {
    const slug = slugOf(r.id);
    if (!photos[slug]) add("mineur", "photos", r.id, "pas de photo");
    else if (!photoFiles.has(slug))
      add("majeur", "photos", r.id, `photo déclarée mais public/recettes/${slug}.webp absent`);
  }
  for (const slug of Object.keys(photos))
    if (!ids.has(slug)) add("mineur", "photos", slug, "photo sans recette du seed (renommée ou supprimée ?)");

  // ---- Matériel (même calcul que la fiche recette, src/server/menu-view.ts)
  const CONTAINERS = ["poêle", "casserole", "sauteuse", "cocotte", "wok"];
  for (const { kind, r } of all) {
    const texts = textsOf(r);
    const text = texts.join(" ").toLowerCase();
    const modes = (r.blocks ?? []).map((b) => b.mode);
    const eq = equipmentOf(modes, texts);
    if (!eq.length) add("majeur", "matériel", r.id, "aucun matériel déduit");
    // Le réchauffage du jour du repas (`jj`) ne compte pas : `oven` décrit la session.
    const sessionText = texts
      .filter((t) => t !== r.jj)
      .join(" ")
      .toLowerCase();
    const usesOven = modes.includes("four") || /\bfour\b|enfourn/.test(sessionText);
    if (kind === "plat" && usesOven && r.oven === false)
      add("majeur", "matériel", r.id, "passe au four mais `oven: false` (planning de session faussé)");
    if (kind === "plat" && r.oven === true && !usesOven)
      add("mineur", "matériel", r.id, "`oven: true` sans cuisson au four");
    const hob =
      modes.includes("feu") ||
      /\b(fais (revenir|dorer|cuire)|saisis|porte à ébullition|mijote|fais bouillir)/.test(text);
    if (hob && !eq.some((x) => CONTAINERS.includes(x)) && !(kind === "soupe" && modes.includes("blender")))
      add("mineur", "matériel", r.id, "cuisson sur le feu sans récipient nommé (poêle, casserole, cocotte…)");
    if (
      usesOven &&
      !/allant au four/.test(text) &&
      !eq.some((x) =>
        ["moule", "plat à gratin", "plaque du four", "papier cuisson", "cocotte", "ramequins"].includes(x),
      )
    )
      add("mineur", "matériel", r.id, "cuisson au four sans plat ni moule nommé");
  }

  const order: Record<Severity, number> = { critique: 0, majeur: 1, mineur: 2 };
  return out.sort(
    (a, b) => order[a.sev] - order[b.sev] || a.cat.localeCompare(b.cat) || a.id.localeCompare(b.id),
  );
}
