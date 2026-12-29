import Link from "next/link";
import { JsonLd } from "@/components/associations/JsonLd";
import { CantineTool } from "@/components/seo/CantineTool";
import { Breadcrumbs, Faq, PageFrame, SectionHead } from "@/components/seo/Shell";
import { Pill } from "@/components/ui/Pill";
import { FOOD_GROUPS } from "@/engine/canteen";
import { cantineFr as t } from "@/i18n/cantine";
import { CANTINE_DINNERS } from "@/seo/cantine";
import { breadcrumbJsonLd, faqJsonLd, type Crumb } from "@/seo/jsonld";
import { fitTitle, pageMetadata } from "@/seo/meta";

const PATH = "/menu-de-la-semaine/cantine";

export const metadata = pageMetadata({
  title: fitTitle(t.metaTitle),
  description: t.metaDescription,
  path: PATH,
  indexable: true,
  image: "/og/menu-de-la-semaine/cantine",
  imageAlt: t.title,
});

const crumbs: Crumb[] = [
  { name: "Accueil", path: "/" },
  { name: "Menus de la semaine", path: "/menus" },
  { name: t.crumb, path: PATH },
];

function List({ items }: { items: readonly string[] }) {
  return (
    <ul className="card flex flex-col">
      {items.map((item) => (
        <li key={item} className="row !min-h-11">
          <span className="row-main">{item}</span>
        </li>
      ))}
    </ul>
  );
}

export default function CanteenDinnersPage() {
  return (
    <PageFrame>
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      <JsonLd data={faqJsonLd(t.faqItems)} />
      <Breadcrumbs crumbs={crumbs} />
      <header className="flex flex-col gap-4">
        <h1 className="t-hero t-hero--page">{t.title}</h1>
        <p className="t-body max-w-[640px] text-lg">{t.lead}</p>
      </header>

      <CantineTool dinners={CANTINE_DINNERS} />

      <section aria-labelledby="doublons" className="flex flex-col gap-3.5">
        <SectionHead id="doublons" title={t.groups.title} />
        <p className="max-w-[640px]">{t.groups.lead}</p>
        <ul className="flex flex-wrap gap-2">
          {FOOD_GROUPS.map(([group]) => (
            <li key={group}>
              <Pill>{group}</Pill>
            </li>
          ))}
        </ul>
        <p className="t-small max-w-[640px]">{t.groups.note}</p>
      </section>

      <section aria-labelledby="menu-cantine-ou" className="flex flex-col gap-3.5">
        <SectionHead id="menu-cantine-ou" title={t.where.title} />
        <List items={t.where.items} />
      </section>

      <section aria-labelledby="application" className="flex flex-col gap-3.5">
        <SectionHead id="application" title={t.app.title} />
        <List items={t.app.items} />
        <p className="max-w-[640px]">{t.app.price}</p>
      </section>

      <Faq items={t.faqItems} />

      <section aria-labelledby="ecoles" className="flex flex-col gap-3.5">
        <SectionHead id="ecoles" title={t.link.title} />
        <p className="max-w-[640px]">{t.link.lead}</p>
        <p>
          <Link href="/associations" className="lnk inline-flex min-h-11 items-center">
            {t.link.cta}
          </Link>
        </p>
      </section>
    </PageFrame>
  );
}
