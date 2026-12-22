/** Configuration du SEO programmatique : seuils, constantes du site et combinaisons de menus ciblées. */

export const SITE_URL = (process.env.APP_URL ?? "https://finpret.app").replace(/\/$/, "");
export const BRAND = "Fin Prêt";
/** Inscription (et non connexion) : cible de tous les CTA des pages publiques. */
export const SIGNUP_PATH = "/login?mode=inscription";
/** Inscription qui met une recette dans la première semaine : l'identifiant suit le lien de confirmation. */
export const signupWithRecipe = (id: string) =>
  `${SIGNUP_PATH}&next=${encodeURIComponent(`/onboarding?recette=${id}`)}`;
/** Image de partage de l'accueil et de la FAQ (WhatsApp, Facebook, LinkedIn). JPEG fixe : à refaire si le titre de l'accueil change. */
export const SHARE_IMAGE = {
  url: "/accueil/partage.jpg",
  width: 1200,
  height: 630,
  alt: "Cuisine dimanche. Mange toute la semaine. Cinq plats de Fin Prêt, l'application de batch cooking en famille",
};
export const CTA_LABEL = "Génère ton menu personnalisé";

/**
 * Date de dernière mise à jour du contenu du catalogue (seed/*.json et gabarits de ce dossier).
 * À avancer à chaque changement de contenu : elle alimente `lastmod` du sitemap et `dateModified`.
 */
export const CONTENT_LASTMOD = "2026-12-07";

/**
 * Les menus générés ne diffèrent que par un filtre et l'échelle : ils restent accessibles (anciens liens) mais en `noindex`.
 * Les pages indexables de menu sont les exemples de `exemples.ts`.
 */
export const GENERATED_MENUS_INDEXABLE = false;

/** Un menu n'est indexable que s'il contient au moins ce nombre de recettes distinctes. */
export const MIN_RECIPES_PER_MENU = 5;
/** Un hub n'est indexable que s'il propose au moins ce nombre de recettes et de menus indexables. */
export const MIN_RECIPES_PER_HUB = 5;
export const MIN_MENUS_PER_HUB = 2;
/** Nombre de repas d'un menu de la semaine (dîners). */
export const MEALS_PER_MENU = 5;

export const PERSONS = [2, 4, 6] as const;
export type Persons = (typeof PERSONS)[number];

export const CONSTRAINTS = ["classique", "vegetarien"] as const;
export type Constraint = (typeof CONSTRAINTS)[number];

export const FORMATS = ["batch"] as const;
export type MenuFormat = (typeof FORMATS)[number];

export type Combination = { persons: Persons; constraint: Constraint; format: MenuFormat };

/** Toutes les combinaisons ciblées : nombre de personnes × contrainte × format. Pour en retirer ou en ajouter, voir SEO.md. */
export const COMBINATIONS: readonly Combination[] = PERSONS.flatMap((persons) =>
  CONSTRAINTS.flatMap((constraint) => FORMATS.map((format) => ({ persons, constraint, format }))),
);

export const CONSTRAINT_SLUG: Record<Constraint, string | null> = {
  classique: null,
  vegetarien: "vegetarien",
};

export function menuSlug({ persons, constraint, format }: Combination): string {
  return ["semaine", `${persons}-personnes`, CONSTRAINT_SLUG[constraint], format === "batch" ? "batch-cooking" : null]
    .filter(Boolean)
    .join("-");
}
