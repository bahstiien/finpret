import { JsonLd } from "@/components/associations/JsonLd";
import { CompareHeader, CompareScreens, CompareTable, Reasons } from "@/components/seo/Compare";
import { Breadcrumbs, Faq, PageFrame, SectionHead } from "@/components/seo/Shell";
import { BASTA_PATH, bastaFr as t } from "@/i18n/basta";
import { SHARE_IMAGE } from "@/seo/config";
import { breadcrumbJsonLd, faqJsonLd, type Crumb } from "@/seo/jsonld";
import { pageMetadata } from "@/seo/meta";

export const metadata = pageMetadata({
  title: t.metaTitle,
  description: t.metaDescription,
  path: BASTA_PATH,
  indexable: true,
  image: SHARE_IMAGE.url,
  imageAlt: SHARE_IMAGE.alt,
});

const crumbs: Crumb[] = [
  { name: "Accueil", path: "/" },
  { name: t.crumb, path: BASTA_PATH },
];

/** Deux semaines en cases : les jours d'essai sont remplis (le texte à côté donne le chiffre). */
function Days({ on, color }: { on: number; color: string }) {
  return (
    <span aria-hidden="true" className="grid w-fit grid-cols-7 gap-0.5">
      {Array.from({ length: 14 }, (_, i) => (
        <span key={i} className="size-3 border-2 border-line" style={i < on ? { background: color } : undefined} />
      ))}
    </span>
  );
}

export default function AlternativeBastaPage() {
  const [, finpret, basta] = t.compare.head;
  // Barres à l'échelle du plus gros montant ; un texte sans montant n'a pas de barre.
  const amount = (text: string) => parseFloat(text.replace(",", "."));
  const max = Math.max(...t.cost.rows.flatMap(([, ...cells]) => cells.map((c) => amount(c) || 0)));
  return (
    <PageFrame>
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      <JsonLd data={faqJsonLd(t.faq)} />
      <Breadcrumbs crumbs={crumbs} />
      <CompareHeader title={t.title} lead={t.lead} checked={t.checked} />

      <section aria-label={t.duel.label} className="relative grid grid-cols-2 gap-3 min-[900px]:gap-6">
        {t.duel.sides.map((s) => {
          const ours = s.name === finpret;
          return (
            <div key={s.name} className={`card flex flex-col gap-3 ${ours ? "tone-violet" : ""}`}>
              <h2 className="t-3">{s.name}</h2>
              <p className="flex flex-col">
                <span className="num-l">{s.month}</span>
                <span className="t-ui">{t.duel.perMonth}</span>
              </p>
              <p className="mono t-small font-bold">{s.year}</p>
              <Days on={s.days} color={ours ? "var(--banane)" : "var(--ink)"} />
              <p className="t-ui">{s.trial}</p>
              <p className="t-ui">{s.free}</p>
            </div>
          );
        })}
        <span aria-hidden="true" className="sticker tone-banane tilt-r absolute left-1/2 top-3 -translate-x-1/2">
          VS
        </span>
      </section>

      <Reasons title={t.why.title} items={t.why.items} />

      <section aria-labelledby="cout" className="flex flex-col gap-3">
        <SectionHead id="cout" title={t.cost.title} />
        <div className="grid gap-4 min-[900px]:grid-cols-3">
          {t.cost.rows.map(([formula, finpretCost, bastaCost]) => (
            <div key={formula} className="card flex flex-col gap-3">
              <h3 className="t-3">{formula}</h3>
              {(
                [
                  [finpret, finpretCost!, "var(--violet)"],
                  [basta, bastaCost!, "var(--ink)"],
                ] as const
              ).map(([name, text, color]) => (
                <div key={name} className="flex flex-col gap-1">
                  <p className="t-small flex flex-wrap items-baseline justify-between gap-x-3">
                    <span>{name}</span>
                    <span className={amount(text!) >= 0 ? "mono t-ui" : "t-ui"}>{text}</span>
                  </p>
                  {amount(text!) >= 0 && (
                    <span aria-hidden="true" className="bar">
                      <span className="bar-fill" style={{ width: `${(amount(text!) / max) * 100}%`, background: color }} />
                    </span>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
        <p className="t-small">{t.cost.note}</p>
      </section>

      <CompareTable
        title={t.compare.title}
        head={t.compare.head}
        rows={t.compare.rows.map((r) => ({ ...r, cells: [r.finpret, r.basta] }))}
      />

      <CompareScreens title={t.screens.title} courses={t.screens.courses} session={t.screens.session} />

      <Faq items={t.faq} />

      <p className="t-small">{t.trademark}</p>
    </PageFrame>
  );
}
