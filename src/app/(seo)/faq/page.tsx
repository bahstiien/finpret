import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/associations/JsonLd";
import { Breadcrumbs, Faq, PageFrame } from "@/components/seo/Shell";
import { BASTA_PATH, bastaFr } from "@/i18n/basta";
import { faqFr as t } from "@/i18n/faq";
import { MEALIME_PATH, mealimeFr } from "@/i18n/mealime";
import { SHARE_IMAGE } from "@/seo/config";
import { breadcrumbJsonLd, faqJsonLd, type Crumb } from "@/seo/jsonld";

export const metadata: Metadata = {
  title: { absolute: t.metaTitle },
  description: t.metaDescription,
  alternates: { canonical: "/faq" },
  openGraph: {
    title: t.metaTitle,
    description: t.metaDescription,
    url: "/faq",
    siteName: "Fin Prêt",
    locale: "fr_FR",
    type: "website",
    images: [SHARE_IMAGE],
  },
  twitter: { card: "summary_large_image", title: t.metaTitle, description: t.metaDescription },
};

const crumbs: Crumb[] = [
  { name: "Accueil", path: "/" },
  { name: t.title, path: "/faq" },
];

export default function FaqPage() {
  return (
    <PageFrame>
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      <JsonLd data={faqJsonLd(t.sections.flatMap((s) => s.items))} />
      <Breadcrumbs crumbs={crumbs} />
      <header className="flex flex-col gap-4">
        <h1 className="t-hero t-hero--page">{t.title}</h1>
        <p className="t-body max-w-[640px] text-lg">{t.lead}</p>
        <nav aria-label={t.toc} className="flex flex-wrap gap-x-5 gap-y-2">
          {t.sections.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="lnk t-small inline-flex min-h-11 items-center">
              {s.title}
            </a>
          ))}
        </nav>
      </header>
      {t.sections.map((s) => (
        <Faq key={s.id} id={s.id} title={s.title} items={s.items} />
      ))}
      <p className="t-body flex flex-wrap gap-x-5">
        <Link href="/contact" className="lnk inline-flex min-h-11 items-center">
          {t.contact}
        </Link>
        <Link href={BASTA_PATH} className="lnk inline-flex min-h-11 items-center">
          {bastaFr.link}
        </Link>
        <Link href={MEALIME_PATH} className="lnk inline-flex min-h-11 items-center">
          {mealimeFr.link}
        </Link>
      </p>
    </PageFrame>
  );
}
