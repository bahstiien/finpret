import type { Cake, Main, Protein, Simple, Soup } from "./catalog/schema";
import { allIngredientKeys, dietTags, recipeAllergens, unknownAllergens } from "./catalog/derive";
import { adaptRecipe, type Missing } from "./appliances";
import { economyBonus } from "./cost";
import type { DietRules, Equipment, Feedback, Library, Pantry, Ratings } from "./types";

/**
 * Environnement d'un calcul du moteur : catalogue filtré, garde-manger, avis et tirage aléatoire.
 * Remplace l'état global du prototype (LIB, pantry, ratings, IGNORE_DISLIKE…).
 */
export type Env = {
  lib: Library;
  pantry: Pantry;
  /** Bonus anti-gaspi par ingrédient à date courte du garde-manger (`urgencyBonus`). */
  urgency: Record<string, number>;
  ratings: Ratings;
  /** Retours « aimé par les enfants » / « trop long » : simples pondérations du tirage, jamais des filtres. */
  feedback: Feedback;
  random: () => number;
  /** Dernier recours de la génération : les recettes refusées (👎) redeviennent possibles. */
  ignoreDislike: boolean;
  /** Régime du foyer (le catalogue est déjà filtré ; sert aussi aux plafonds de protéines). */
  diet: DietRules | null;
  /** Bonus de tirage des recettes importées par le foyer (+0,3, §8.8). */
  bonus: Record<string, number>;
  /**
   * Recherche par id dans tout le catalogue, régime compris : une semaine enregistrée reste lisible
   * même si le foyer a depuis changé de régime, d'allergies ou de refus.
   */
  mainById: Map<string, Main>;
  soupById: Map<string, Soup>;
  simpleById: Map<string, Simple>;
  cakeById: Map<string, Cake>;
  /** Recettes que le régime du foyer autorise : seules celles-ci peuvent être choisies à la main. */
  allowed: Set<string>;
  /** Recettes qui demandent un appareil sans remplaçant dans ce foyer : lisibles dans un menu existant, jamais proposées. */
  missing: Map<string, Missing>;
};

/** Le régime, les allergènes et les refus filtrent le catalogue avant tout le reste (§7.3, point 7). */
export function dietAllows(
  rules: DietRules,
  recipe: { ing: Record<string, number>; sv?: { ing: Record<string, number> }[]; p?: Protein },
  ingredients: Library["ingredients"],
) {
  const keys = allIngredientKeys(recipe);
  if (rules.refused.some((k) => keys.includes(k))) return false;
  if (rules.allergens.length) {
    // Dans le doute, on écarte : un allergène inconnu n'est jamais proposé à un foyer allergique.
    if (unknownAllergens(keys, ingredients).length) return false;
    const allergens = recipeAllergens(keys, ingredients);
    if (rules.allergens.some((a) => (allergens as string[]).includes(a))) return false;
  }
  if (rules.diet === "vegetarien" || rules.diet === "pescetarien") {
    if (!dietTags(keys, recipe.p).includes(rules.diet)) return false;
  }
  return true;
}

export function createEnv(options: {
  lib: Library;
  pantry?: Pantry;
  urgency?: Record<string, number>;
  ratings?: Ratings;
  feedback?: Feedback;
  random: () => number;
  diet?: DietRules;
  bonus?: Record<string, number>;
  /** Types de goûter retenus (réglage « Goûter de la semaine ») ; tous si absent. */
  cakeTypes?: readonly string[];
  /** Appareils du foyer : consignes réécrites sans ceux qui manquent. Absent : catalogue tel quel. */
  equipment?: Equipment;
}): Env {
  const missing = new Map<string, Missing>();
  const adapt = <R extends Main | Soup | Simple | Cake>(list: R[]): R[] =>
    !options.equipment
      ? list
      : list.map((r) => {
          const a = adaptRecipe(r, options.equipment!);
          if (a.missing && (!options.diet || dietAllows(options.diet, r, options.lib.ingredients))) missing.set(r.id, a.missing);
          return a.recipe;
        });
  const full: Library = {
    ...options.lib,
    mains: adapt(options.lib.mains),
    soups: adapt(options.lib.soups),
    simples: adapt(options.lib.simples),
    cakes: adapt(options.lib.cakes),
  };
  const allow = <R extends { id: string; ing: Record<string, number> }>(r: R) =>
    !missing.has(r.id) && (!options.diet || dietAllows(options.diet, r, options.lib.ingredients));
  const minProtein = options.diet?.minProtein ?? 0;
  // Une recette importée aux macros inconnues (`mu`) n'est pas écartée par le seuil de protéines.
  const meal = <R extends { id: string; ing: Record<string, number>; m: readonly number[]; mu?: true }>(r: R) =>
    allow(r) && (r.mu === true || (r.m[1] ?? 0) >= minProtein);
  const filtered = {
    mains: full.mains.filter(meal),
    soups: full.soups.filter(meal),
    simples: full.simples.filter(meal),
    cakes: full.cakes.filter(
      (c) => allow(c) && (!options.cakeTypes || options.cakeTypes.includes(c.t)),
    ),
  };
  // Recettes supprimées par le foyer : retirées du tirage, mais encore lisibles par les semaines qui les contiennent.
  // Objectif économique : les plats les moins chers par portion passent plus souvent au tirage.
  const bonus = { ...options.bonus };
  if (options.diet?.economical) {
    const cheap = economyBonus(options.lib, [...filtered.mains, ...filtered.soups, ...filtered.simples]);
    for (const [id, b] of Object.entries(cheap)) bonus[id] = (bonus[id] ?? 0) + b;
  }
  const retired = new Set(options.lib.retired ?? []);
  const active = <R extends { id: string }>(list: R[]) =>
    retired.size ? list.filter((r) => !retired.has(r.id)) : list;
  const lib: Library = {
    ...options.lib,
    mains: active(filtered.mains),
    soups: active(filtered.soups),
    simples: active(filtered.simples),
    cakes: active(filtered.cakes),
  };
  return {
    lib,
    missing,
    pantry: options.pantry ?? {},
    urgency: options.urgency ?? {},
    ratings: options.ratings ?? {},
    feedback: options.feedback ?? {},
    random: options.random,
    ignoreDislike: false,
    diet: options.diet ?? null,
    bonus,
    mainById: new Map(full.mains.map((r) => [r.id, r])),
    soupById: new Map(full.soups.map((r) => [r.id, r])),
    simpleById: new Map(full.simples.map((r) => [r.id, r])),
    cakeById: new Map(full.cakes.map((r) => [r.id, r])),
    allowed: new Set(
      [...filtered.mains, ...filtered.soups, ...filtered.simples, ...filtered.cakes].map((r) => r.id),
    ),
  };
}

/**
 * Plafonds de protéines effectifs : pour un foyer végétarien ou pescétarien, le plafond « végétarien »
 * ne limite plus rien (sinon aucune semaine de 4 plats ne serait possible).
 */
export function effectiveSettings<S extends { proteinCaps: Record<string, number> }>(env: Env, s: S): S {
  if (env.diet?.diet !== "vegetarien" && env.diet?.diet !== "pescetarien") return s;
  return { ...s, proteinCaps: { ...s.proteinCaps, veg: Number.POSITIVE_INFINITY } };
}

export const allowed = (env: Env, r: { id: string }) => env.ignoreDislike || env.ratings[r.id] !== -1;
/** Recette du monde : origine autre que la France. */
export const isWorld = (r: { o?: string | null } | null | undefined) => !!r && !!r.o && r.o !== "fr";

/** Recette d'un repas de la réserve (plat de batch ou soupe). */
export const bankRecipe = (env: Env, id: string) => env.mainById.get(id) ?? env.soupById.get(id);
/** N'importe quelle recette de repas. */
export const anyRecipe = (env: Env, id: string) =>
  env.mainById.get(id) ?? env.soupById.get(id) ?? env.simpleById.get(id) ?? null;
