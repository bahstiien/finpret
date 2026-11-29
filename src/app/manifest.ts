import type { MetadataRoute } from "next";
import { fr } from "@/i18n/fr";
import { FEATURES } from "@/lib/features";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: fr.app.name,
    short_name: fr.app.shortName,
    description: fr.app.description,
    lang: "fr",
    start_url: "/semaine",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#FFF8E7",
    theme_color: "#FFF8E7",
    categories: ["food", "lifestyle", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Cible de partage pour l'import de recettes par lien (SPEC §8.8).
    ...(FEATURES.recipeImport
      ? {
          share_target: {
            action: "/decouvrir/import",
            method: "GET" as const,
            params: { title: "title", text: "text", url: "url" },
          },
        }
      : {}),
  };
}
