import Link from "next/link";
import { JsonLd } from "@/components/associations/JsonLd";
import { Breadcrumbs, LinkCard, PageFrame } from "@/components/seo/Shell";
import { BASTA_PATH, bastaFr } from "@/i18n/basta";
import { MEALIME_PATH, mealimeFr } from "@/i18n/mealime";
import { HUBS, INDEXABLE_HUBS } from "@/seo/hubs";
import { breadcrumbJsonLd, type Crumb } from "@/seo/jsonld";
import { pageMetadata } from "@/seo/meta";
import { nb } from "@/lib/typography";

const DESCRIPTION = "Le batch cooking pour la famille : pour débutant, en famille, sans four. Recettes du catalogue Fin Prêt.";

export const metadata = pageMetadata({
  title: "Batch cooking : guides, menus et recettes | Fin Prêt",
  description: DESCRIPTION,
  path: "/batch-cooking",
  indexable: INDEXABLE_HUBS.length > 0,
  image: "/og/batch-cooking/index",
  imageAlt: "Batch cooking Fin Prêt",
});

export default function BatchCookingIndex() {
  const crumbs: Crumb[] = [
    { name: "Accueil", path: "/" },
    { name: "Batch cooking", path: "/batch-cooking" },
  ];
  return (
    <PageFrame>
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      <Breadcrumbs crumbs={crumbs} />
      <header className="flex flex-col items-center gap-4 text-center">
        <h1 className="t-hero t-hero--page">
          Batch cooking&nbsp;: guides, menus et recettes
        </h1>
        <p className="t-body max-w-[640px] text-lg">{nb(DESCRIPTION)}</p>
      </header>
      <ul className="grid gap-4 min-[900px]:grid-cols-3">
        {HUBS.map((h) => (
          <li key={h.slug} className="flex">
            <LinkCard href={`/batch-cooking/${h.slug}`} kicker="Batch cooking" tone="tone-session" title={h.h1} />
          </li>
        ))}
      </ul>
      <p className="t-body flex flex-wrap justify-center gap-x-5 text-center">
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
