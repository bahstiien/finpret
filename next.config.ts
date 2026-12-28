import withSerwistInit from "@serwist/next";
import type { NextConfig } from "next";

const withSerwist = withSerwistInit({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  // Le service worker gêne le rechargement à chaud : actif seulement en production.
  disable: process.env.NODE_ENV === "development",
  // Par défaut, Serwist recharge la page au retour du réseau : sur une connexion instable, cela effaçait la saisie en
  // cours (tunnel, formulaires) et affichait une erreur si le rechargement échouait. Courses se resynchronise seule.
  reloadOnOnline: false,
  // Par défaut, Serwist précharge tout public/ chez chaque visiteur, dont 87 Mo de photos de recettes. L'app les affiche
  // par /_next/image : celles déjà vues restent hors ligne grâce au cache d'exécution (defaultCache).
  globPublicPatterns: ["{brand,fonts,icons}/**"],
});

const nextConfig: NextConfig = {
  // Build de production à part : `next build` (hook pre-push, Playwright) ne se bat pas
  // avec un `next dev` déjà lancé sur .next.
  distDir: process.env.NODE_ENV === "production" ? ".next-build" : ".next",
  // Image Docker minimale : `.next-build/standalone` contient le serveur et ses seules dépendances.
  // Le mode standalone crée des symlinks, refusés sous Windows sans droits : on ne l'active que là où il sert (Docker, CI).
  ...(process.platform === "win32" ? {} : { output: "standalone" as const }),
  reactStrictMode: true,
  poweredByHeader: false,
  // Menus de cantine jusqu'à 5 Mo (MAX_MENU_BYTES) : au-delà de la limite (1 Mo par défaut), Next fait planter la page.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  images: { formats: ["image/avif", "image/webp"] },
  // Anciennes adresses /app/* (liens d'e-mails déjà envoyés, PWA installées, favoris) : redirection permanente.
  async redirects() {
    const moved: [string, string][] = [
      ["shopping", "courses"],
      ["discover", "decouvrir"],
      ["print", "imprimer"],
      ["progress", "progres"],
      ["session", "session"],
      ["abonnement", "abonnement"],
    ];
    return [
      { source: "/app", destination: "/semaine", permanent: true },
      // L'onglet Stock n'existe plus : le garde-manger se règle dans le tunnel « nouvelle semaine ».
      { source: "/stock", destination: "/semaine/nouvelle", permanent: true },
      { source: "/app/stock", destination: "/semaine/nouvelle", permanent: true },
      ...moved.map(([from, to]) => ({
        source: `/app/${from}/:path*`,
        destination: `/${to}/:path*`,
        permanent: true,
      })),
    ];
  },
};

export default withSerwist(nextConfig);
