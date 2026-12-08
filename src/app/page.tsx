import type { Metadata } from "next";
import { Home } from "@/components/home/Home";
import { JsonLd } from "@/components/associations/JsonLd";
import { fr } from "@/i18n/fr";
import { homeJsonLd } from "@/seo/jsonld";
import "@/styles/home.css";

const t = fr.landing;

export const metadata: Metadata = {
  title: { absolute: t.metaTitle },
  description: t.metaDescription,
  alternates: { canonical: "/" },
  openGraph: {
    title: t.metaTitle,
    description: t.metaDescription,
    url: "/",
    siteName: "Fin Prêt",
    locale: "fr_FR",
    type: "website",
    images: [{ url: "/icons/icon-512.png", width: 512, height: 512, alt: "Logo Fin Prêt" }],
  },
  twitter: { card: "summary", title: t.metaTitle, description: t.metaDescription },
};

export default function HomePage() {
  return (
    <>
      <JsonLd data={homeJsonLd(t.metaDescription)} />
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-r2 focus:bg-banana focus:px-4 focus:py-3 focus:font-bold focus:text-[var(--ink-fixed)]"
      >
        {t.skip}
      </a>
      <Home />
    </>
  );
}
