import { JsonLd } from "@/components/associations/JsonLd";
import { CompareHeader, CompareScreens, CompareTable, Reasons } from "@/components/seo/Compare";
import { Breadcrumbs, Faq, PageFrame, SectionHead } from "@/components/seo/Shell";
import { Icon } from "@/components/ui/Icon";
import { MEALIME_PATH, mealimeFr as t } from "@/i18n/mealime";
import { SHARE_IMAGE } from "@/seo/config";
import { breadcrumbJsonLd, faqJsonLd, type Crumb } from "@/seo/jsonld";
import { pageMetadata } from "@/seo/meta";

export const metadata = pageMetadata({
  title: t.metaTitle,
  description: t.metaDescription,
  path: MEALIME_PATH,
  indexable: true,
  image: SHARE_IMAGE.url,
  imageAlt: SHARE_IMAGE.alt,
});

const crumbs: Crumb[] = [
  { name: "Accueil", path: "/" },
  { name: t.crumb, path: MEALIME_PATH },
];

export default function AlternativeMealimePage() {
  return (
    <PageFrame>
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      <JsonLd data={faqJsonLd(t.faq)} />
      <Breadcrumbs crumbs={crumbs} />
      <CompareHeader title={t.title} lead={t.lead} checked={t.checked} />

      <section aria-labelledby="annonce" className="flex flex-col gap-3">
        <SectionHead id="annonce" title={t.closing.title} />
        <ul className="grid gap-4 min-[900px]:grid-cols-3">
          {t.closing.items.map((item) => (
            <li key={item.title} className="card flex flex-col gap-1">
              <h3 className="t-3">{item.title}</h3>
              <p className="t-body">{item.text}</p>
            </li>
          ))}
        </ul>
        <p className="t-small">{t.closing.source}</p>
      </section>

      <Reasons title={t.why.title} items={t.why.items} />

      <section aria-labelledby="offre" className="flex flex-col gap-3">
        <SectionHead id="offre" title={t.offer.title} />
        <div className="grid gap-4 sm:grid-cols-2">
          {t.offer.plans.map((p, i) => (
            <div key={p.name} className={`card flex flex-col gap-3 ${i === 0 ? "tone-violet" : ""}`}>
              <h3 className="t-3">{p.name}</h3>
              <p className="flex flex-col">
                <span className="num-l">{p.amount}</span>
                <span className="t-ui">{p.unit}</span>
              </p>
              <ul className="flex flex-col gap-2">
                {p.items.map((item) => (
                  <li key={item} className="t-body flex items-start gap-2">
                    <Icon name="check" className="mt-1 size-4 shrink-0" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="t-small">{t.offer.note}</p>
      </section>

      <CompareTable title={t.compare.title} head={t.compare.head} rows={t.compare.rows} />
      <p className="t-small">{t.compare.note}</p>

      <CompareScreens title={t.screens.title} courses={t.screens.courses} session={t.screens.session} />

      <Faq items={t.faq} />

      <p className="t-small">{t.trademark}</p>
    </PageFrame>
  );
}
