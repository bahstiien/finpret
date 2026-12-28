import type { Metadata } from "next";
import { sql } from "kysely";
import { DiscoverScreen, type DiscoverRecipe, type PlannedDish } from "@/components/discover/DiscoverScreen";
import { FIRST } from "@/components/discover/first";
import { TipBubble } from "@/components/getting-started/TipBubble";
import { tipForTab } from "@/server/getting-started";

import { ALLERGENS } from "@/engine/catalog/allergens";
import type { Protein } from "@/engine/catalog/schema";
import {
  allIngredientKeys,
  breakfastId,
  dietTags,
  recipeAllergens,
  unknownAllergens,
} from "@/engine/catalog/derive";
import { monthOf, weekRecipeIds } from "@/engine/compose";
import { adaptFreeText } from "@/engine/appliances";
import { createEnv, dietAllows } from "@/engine/env";
import { originOf } from "@/engine/origins";
import { eligible } from "@/engine/season";
import { fr } from "@/i18n/fr";
import { toDietRules, toEquipment } from "@/lib/settings";
import { loadLibrary } from "@/server/catalog";
import { loadHouseholdContext } from "@/server/household-context";
import { flagOf } from "@/server/menu-view";
import { requireHousehold, withSession } from "@/server/session";
import { currentAndNext } from "@/server/weeks";
import { recipePhoto } from "@/seo/images";

export const metadata: Metadata = { title: fr.nav.discover };

/** Onglet Découvrir (§8.2) : tout le catalogue, filtré par défaut selon le régime et les allergènes du foyer. */
export default async function DiscoverPage({
  searchParams,
}: {
  searchParams: Promise<{ open?: string; plan?: string; origin?: string }>;
}) {
  const params = await searchParams;
  const { user, household } = await requireHousehold("/decouvrir");
  const ctx = await loadHouseholdContext(household.id);
  const { lib: full, imported } = await loadLibrary(household.id);
  // Les recettes supprimées par le foyer ne sont plus proposées.
  const retired = new Set(full.retired ?? []);
  const lib = {
    ...full,
    mains: full.mains.filter((r) => !retired.has(r.id)),
    soups: full.soups.filter((r) => !retired.has(r.id)),
    simples: full.simples.filter((r) => !retired.has(r.id)),
    cakes: full.cakes.filter((r) => !retired.has(r.id)),
  };
  const tip = await tipForTab("discover", {
    userId: user.id,
    householdId: household.id,
    timezone: ctx.timezone,
  });
  const { current, next, today } = currentAndNext(ctx);
  const week = next ?? current;
  const month = monthOf(week?.start_date ?? today);
  // Environnement sans filtre de régime : Découvrir montre tout, en signalant ce qui est exclu.
  const env = createEnv({
    lib,
    pantry: ctx.pantry,
    ratings: ctx.ratings,
    feedback: ctx.feedback,
    random: Math.random,
    equipment: toEquipment(ctx.settings),
  });
  const rules = toDietRules(ctx.settings);
  const allergenName = (a: string) => ALLERGENS[a as keyof typeof ALLERGENS] ?? a;

  // Recettes déjà cuisinées par le foyer (passeport) : section et puce « Déjà faites ».
  const cookRows = await withSession((db) =>
    db
      .selectFrom("recipe_cooks")
      .select([
        "recipe_id",
        sql<number>`count(*)::int`.as("times"),
        sql<string>`max(cooked_on)::text`.as("last"),
      ])
      .where("household_id", "=", household.id)
      .groupBy("recipe_id")
      .execute(),
  );
  const cooks = new Map(cookRows.map((c) => [c.recipe_id, { times: Number(c.times), last: c.last }]));

  const feedbackOf = (id: string) => ({
    rating: (ctx.ratings[id] ?? null) as 1 | -1 | null,
    kids: !!ctx.feedback[id]?.kids,
    long: !!ctx.feedback[id]?.long,
  });
  const inWeek = new Set([current, next].flatMap((w) => (w ? weekRecipeIds(w.plan) : [])));
  const own = (id: string, r: { mu?: true }) => {
    const meta = imported[id];
    return {
      imported: !!meta,
      source: meta ? { name: meta.sourceName, url: meta.sourceUrl } : null,
      inWeek: inWeek.has(id),
      cooked: cooks.get(id) ?? null,
      macrosUnknown: r.mu === true,
    };
  };

  const describe = (r: {
    id: string;
    ing: Record<string, number>;
    sv?: { ing: Record<string, number> }[];
    p?: Protein;
  }) => {
    const keys = allIngredientKeys(r);
    const allergens = recipeAllergens(keys, lib.ingredients);
    const unknown = unknownAllergens(keys, lib.ingredients).map((k) => lib.ingredients[k]?.l ?? k);
    const blocked = rules.allergens.filter((a) => (allergens as string[]).includes(a));
    const refused = rules.refused.filter((k) => keys.includes(k)).map((k) => lib.ingredients[k]?.l ?? k);
    const appliance = env.missing.get(r.id);
    const dietOk = dietAllows(rules, r, lib.ingredients);
    const reasons = [
      ...blocked.map(allergenName),
      ...(rules.allergens.length && unknown.length ? [fr.discover.unknownAllergens(unknown.join(", "))] : []),
      ...refused,
    ];
    return {
      excluded: !dietOk || !!appliance,
      dietOk,
      reasons: [
        ...(dietOk || reasons.length ? reasons : [fr.discover.notYourDiet]),
        ...(appliance ? [fr.discover.needs[appliance]] : []),
      ],
      diets: dietTags(keys, r.p) as string[],
    };
  };
  // Recherche par ingrédient : chaque nom n'est envoyé qu'une fois, les recettes n'en portent que les numéros.
  const ingredientNumbers = new Map(Object.keys(lib.ingredients).map((k, i) => [k, i]));
  const ingredients = (ing: Record<string, number>) =>
    Object.keys(ing).flatMap((k) => ingredientNumbers.get(k) ?? []);
  // Ni dimensions ni texte de remplacement : la liste complète part vers le navigateur, chaque champ compte mille fois.
  const photo = (id: string, name: string) => {
    const p = recipePhoto(id, name);
    return p && { src: p.src, bg: p.bg };
  };

  const recipes: DiscoverRecipe[] = [
    ...[...env.mainById.values()].map((r) => ({ r, kind: "main" as const })),
    ...[...env.soupById.values()].map((r) => ({ r, kind: "soup" as const })),
    ...[...env.simpleById.values()].map((r) => ({ r, kind: "simple" as const })),
  ].map(({ r, kind }) => ({
    id: r.id,
    kind,
    name: r.n,
    short: r.s,
    photo: photo(r.id, r.n),
    description: "d" in r ? r.d : null,
    flag: flagOf(r.o),
    region: originOf(r.o)?.region ?? null,
    origin: r.o ?? null,
    seasonal: eligible(env, r, month),
    kcal: r.m[0],
    protein: r.m[1],
    freezes: "freeze" in r ? r.freeze : false,
    favorite: ctx.ratings[r.id] === 1,
    feedback: feedbackOf(r.id),
    ...own(r.id, r),
    ingredients: ingredients(r.ing),
    ...describe(r),
  }));
  const cakes: DiscoverRecipe[] = [...env.cakeById.values()].map((c) => ({
    id: c.id,
    kind: "cake",
    name: c.n,
    short: c.n,
    photo: photo(c.id, c.n),
    description: `${c.tm} · ${c.parts}. ${c.kid}`,
    flag: null,
    region: null,
    origin: null,
    seasonal: !c.months || c.months.includes(month),
    kcal: c.m[0],
    protein: c.m[1],
    freezes: false,
    favorite: false,
    feedback: feedbackOf(c.id),
    ...own(c.id, c),
    ingredients: ingredients(c.ing),
    ...describe(c),
  }));

  // Petits-déjeuners : décrits en texte libre (allergènes inconnus, voir M2).
  const bf = await withSession((db) =>
    db
      .selectFrom("recipes")
      .select(["id", "data"])
      .where("kind", "=", "breakfast")
      .where("household_id", "is", null)
      .execute(),
  );
  const breakfasts = bf.flatMap((b) => {
    const d = b.data as { n: string; d: string; t: "sucre" | "sale"; m: [number, number] };
    const description = adaptFreeText(d.d, toEquipment(ctx.settings));
    if (!description) return [];
    const id = b.id ?? breakfastId(d.n);
    const name = d.n.replace("{fruit}", fr.discover.seasonalFruit);
    return {
      id,
      name,
      description,
      type: d.t,
      kcal: d.m[0],
      protein: d.m[1],
      photo: recipePhoto(id, name),
    };
  });

  // Plats déjà prévus en semaine : ce que « Mettre au menu » peut remplacer.
  const planned = (id: string) =>
    (env.mainById.get(id) ?? env.soupById.get(id) ?? env.simpleById.get(id))?.s ?? id;
  const when = (slots: { day: number; meal: "lunch" | "dinner" }[]) =>
    slots.map((s) => `${fr.days[s.day - 1]} ${fr.meals[s.meal].toLowerCase()}`).join(", ");
  const dishes: PlannedDish[] = week
    ? [
        ...week.plan.groups.map((g, index) => ({
          kind: "main" as const,
          index,
          id: g.id,
          name: planned(g.id),
          when: when(g.meals.filter((m) => !week.plan.removed.includes(`${m.day}-${m.meal}`))),
        })),
        ...(week.plan.soup
          ? [
              {
                kind: "soup" as const,
                index: 0,
                id: week.plan.soup.id,
                name: planned(week.plan.soup.id),
                when: when(week.plan.soup.days.map((day) => ({ day, meal: "dinner" as const }))),
              },
            ]
          : []),
        ...week.plan.simples.map((s, index) => ({
          kind: "simple" as const,
          index,
          id: s.id,
          name: planned(s.id),
          when: when([{ day: s.day, meal: "dinner" }]),
        })),
      ]
    : [];

  // Les cartes affichées à l'arrivée partent d'abord ; le reste du catalogue suit dans la même réponse.
  // shortcut: 100 ms laissent le temps d'écrire la page. Trop court, tout arrive quand même, mais le catalogue passe devant.
  const origin = /^[a-z]{2}$/.test(params.origin ?? "") ? (params.origin ?? null) : null;
  const all = [...recipes, ...cakes];
  const mineOrDone = (r: DiscoverRecipe) => r.favorite || r.imported || !!r.cooked;
  const head = new Set(
    all.filter((r) => !mineOrDone(r) && !r.excluded && (!origin || r.origin === origin)).slice(0, FIRST),
  );

  return (
    <DiscoverScreen
      dishes={dishes}
      tip={tip && <TipBubble key="tip" tip={tip} />}
      first={all.filter((r) => head.has(r) || mineOrDone(r) || r.id === params.open)}
      rest={new Promise((resolve) => setTimeout(() => resolve(all), 100))}
      ingredientNames={Object.values(lib.ingredients).map((i) => i.l)}
      breakfasts={breakfasts}
      regions={[...new Set(recipes.map((r) => r.region).filter((x): x is string => !!x))]}
      // Semaine figée (session lancée) : plus de « Mettre au menu ».
      week={
        week && !week.frozen && household.role !== "viewer" ? { id: week.id, start: week.start_date } : null
      }
      canEdit={household.role !== "viewer"}
      openId={params.open ?? null}
      openPlan={params.plan === "1"}
      initialOrigin={origin}
      hasRestrictions={
        rules.allergens.length > 0 ||
        rules.refused.length > 0 ||
        env.missing.size > 0 ||
        rules.diet === "vegetarien" ||
        rules.diet === "pescetarien"
      }
    />
  );
}
