import { BRAND, SITE_URL } from "./config";
import { KIND_CATEGORY, type RecipeView } from "./catalog";
import type { Faq } from "./menus";

/** Données structurées schema.org. Chaque fonction renvoie un objet JSON-LD complet (avec @context). */

const CONTEXT = "https://schema.org";
export const abs = (path: string) => `${SITE_URL}${path}`;

/** Durée ISO 8601 : 95 → « PT1H35M ». */
export function isoDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return `PT${h ? `${h}H` : ""}${mm || !h ? `${mm}M` : ""}`;
}

const publisher = { "@type": "Organization", name: BRAND, url: SITE_URL };

/** Nom court d'une étape : son premier membre de phrase (« 1 c.s. d'huile » et « 1,2 kg » ne coupent pas). */
export const stepName = (text: string) => text.split(/\s?[,:;](?=\s)|\s\(|\.(?=\s+\p{Lu}|\s*$)/u)[0]!.trim();

export function recipeJsonLd(r: RecipeView, imageUrl: string, description: string, lastmod: string) {
  const n = r.nutrition;
  return {
    "@context": CONTEXT,
    "@type": "Recipe",
    name: r.name,
    image: [imageUrl],
    description,
    author: publisher,
    datePublished: lastmod,
    dateModified: lastmod,
    ...(r.prepMin !== null && { prepTime: isoDuration(r.prepMin) }),
    ...(r.cookMin !== null && { cookTime: isoDuration(r.cookMin) }),
    ...(r.totalMin !== null && { totalTime: isoDuration(r.totalMin) }),
    recipeYield: r.yieldText,
    recipeCategory: KIND_CATEGORY[r.kind],
    recipeCuisine: r.country ?? "Française",
    ...(r.vegetarian && { suitableForDiet: "https://schema.org/VegetarianDiet" }),
    keywords: [r.short, r.batch ? "batch cooking" : "recette", r.freezable ? "congélation" : null].filter(Boolean).join(", "),
    recipeIngredient: r.ingredients.map((i) => `${i.qty} ${i.label}`.trim()),
    recipeInstructions: r.steps.map((text, i) => ({
      "@type": "HowToStep",
      position: i + 1,
      name: stepName(text),
      text,
      url: abs(`/recettes/${r.slug}#etape-${i + 1}`),
    })),
    ...(n && {
      nutrition: {
        "@type": "NutritionInformation",
        servingSize: "1 portion adulte",
        calories: `${n.kcal} kcal`,
        proteinContent: `${n.protein} g`,
        carbohydrateContent: `${n.carbs} g`,
        fatContent: `${n.fat} g`,
      },
    }),
  };
}

/**
 * Accueil : organisation, site et application. Aucune note, avis ni prix (rien de tel n'est affiché sur la page) :
 * pas de `aggregateRating` ni d'`offers`.
 */
export function homeJsonLd(description: string) {
  return {
    "@context": CONTEXT,
    "@graph": [
      { "@type": "Organization", "@id": abs("/#organization"), name: BRAND, url: abs("/"), logo: abs("/icons/icon-512.png") },
      { "@type": "WebSite", "@id": abs("/#website"), name: BRAND, url: abs("/"), inLanguage: "fr-FR", publisher: { "@id": abs("/#organization") } },
      {
        "@type": "SoftwareApplication",
        name: BRAND,
        url: abs("/"),
        description,
        applicationCategory: "LifestyleApplication",
        operatingSystem: "Web (application web progressive)",
        inLanguage: "fr-FR",
        publisher: { "@id": abs("/#organization") },
      },
    ],
  };
}

export function itemListJsonLd(name: string, items: { name: string; path: string }[]) {
  return {
    "@context": CONTEXT,
    "@type": "ItemList",
    name,
    numberOfItems: items.length,
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, url: abs(it.path) })),
  };
}

export function faqJsonLd(faq: readonly Faq[]) {
  return {
    "@context": CONTEXT,
    "@type": "FAQPage",
    mainEntity: faq.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}

export type Crumb = { name: string; path: string };

export function breadcrumbJsonLd(crumbs: readonly Crumb[]) {
  return {
    "@context": CONTEXT,
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: abs(c.path) })),
  };
}
