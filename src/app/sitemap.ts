import type { MetadataRoute } from "next";
import { SITE_URL } from "@/i18n/associations";
import { CONTENT_LASTMOD } from "@/seo/config";
import { seoPaths } from "@/seo/paths";

/** Pages publiques indexables. Les pages /ecole/[code], /semaine, /asso, /admin et /join n'y figurent pas (SPEC_JANVIER §8 bis). */
export const PUBLIC_PATHS = [
  "/",
  "/associations",
  "/associations/comment-ca-marche",
  "/mentions-legales",
  "/faq",
  "/cgu",
  "/cgv",
  "/confidentialite",
  "/partenariat-associations",
] as const;

/**
 * Un seul sitemap (environ 1 050 URL, très en dessous de la limite de 50 000) : pages publiques et couche SEO
 * (recettes, menus, hubs). Seules les pages indexables y figurent ; les menus et hubs sous le seuil en sont exclus.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const pages: MetadataRoute.Sitemap = PUBLIC_PATHS.map((path) => ({
    url: `${SITE_URL}${path}`, // « / » : même forme que le canonical de l'accueil
    changeFrequency: path.startsWith("/associations") || path === "/" ? "monthly" : "yearly",
    priority: path === "/" ? 1 : path.startsWith("/associations") ? 0.8 : 0.3,
  }));
  const seo: MetadataRoute.Sitemap = seoPaths().map(({ path, priority, lastmod }) => ({
    url: `${SITE_URL}${path}`,
    lastModified: lastmod ?? CONTENT_LASTMOD,
    changeFrequency: "monthly",
    priority,
  }));
  return [...pages, ...seo];
}
