import { JsonLd } from "@/components/associations/JsonLd";
import { Photo } from "@/components/home/Photo";
import { Breadcrumbs, Faq, PageFrame, SectionHead } from "@/components/seo/Shell";
import { Icon } from "@/components/ui/Icon";
import { BASTA_PATH, bastaFr as t } from "@/i18n/basta";
import { home } from "@/i18n/landing";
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

const CELL = "border-2 border-[var(--ink)] p-2 align-top";

/** Un aplat par argument, texte encre ou blanc selon le ton (DESIGN.md, « un domaine, un aplat »). */
const WHY_TONES = ["tone-banane", "tone-green", "tone-peach", "tone-violet", "tone-pink", "tone-blue"];

const MARKS = {
  yes: { tone: "tone-green", sign: <Icon name="check" className="size-4" /> },
  no: { tone: "tone-pink", sign: <Icon name="close" className="size-4" /> },
  unknown: { tone: "tone-chip", sign: "?" },
} as const;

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
      <header className="grid items-center gap-6 min-[900px]:grid-cols-[3fr_2fr]">
        <div className="flex min-w-0 flex-col gap-4">
          <h1 className="t-1">{t.title}</h1>
          <p className="t-body max-w-[640px] text-lg">{t.lead}</p>
          <p className="t-small">{t.checked}</p>
        </div>
        <div aria-hidden="true" className="flex items-center justify-center">
          {["agneau", "pates", "curry"].map((dish, i) => (
            <Photo
              key={dish}
              name={dish}
              alt=""
              width={1000}
              height={1000}
              sizes="(max-width: 899px) 40vw, 190px"
              loading="eager"
              className={`block w-2/5 ${i === 1 ? "relative z-10 -mx-6" : ""}`}
            />
          ))}
        </div>
      </header>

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

      <section aria-labelledby="pourquoi" className="flex flex-col gap-3">
        <SectionHead id="pourquoi" title={t.why.title} />
        <ul className="grid gap-4 sm:grid-cols-2 min-[900px]:grid-cols-3">
          {t.why.items.map((r, i) => (
            <li key={r.title} className="card flex items-start gap-3 sm:flex-col">
              <span aria-hidden="true" className={`grid size-12 shrink-0 place-items-center border-2 border-line ${WHY_TONES[i]}`}>
                <Icon name={r.icon} className="size-6" />
              </span>
              <div className="flex flex-col gap-1">
                <h3 className="t-3">{r.title}</h3>
                <p className="t-body">{r.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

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

      <section aria-labelledby="comparatif" className="flex flex-col gap-3">
        <SectionHead id="comparatif" title={t.compare.title} />
        {/* Trois colonnes à largeur fixe : lisibles sans défilement horizontal sur un téléphone de 375 px. */}
        <table className="t-small w-full table-fixed hyphens-auto break-words border-collapse bg-surface text-left">
          <thead>
            <tr>
              {t.compare.head.map((h) => (
                <th key={h} scope="col" className={`t-ui ${CELL} ${h === finpret ? "tone-violet" : "tone-chip"}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {t.compare.rows.map((row) => (
              <tr key={row.label}>
                <th scope="row" className={CELL}>
                  <Icon name={row.icon} className="mb-1 size-5" />
                  <span className="block">{row.label}</span>
                </th>
                {[row.finpret, row.basta].map((cell, i) => {
                  const mark = row.marks && MARKS[row.marks[i]!];
                  return (
                    <td key={i} className={CELL}>
                      {mark && (
                        <span
                          aria-hidden="true"
                          className={`mono mb-1 grid size-6 place-items-center border-2 border-line font-bold ${mark.tone}`}
                        >
                          {mark.sign}
                        </span>
                      )}
                      {cell}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section aria-labelledby="images" className="flex flex-col gap-3">
        <SectionHead id="images" title={t.screens.title} />
        <div className="mx-auto grid w-full max-w-[640px] grid-cols-2 gap-4">
          {(
            [
              ["ecran-courses", 1818, home.sunday.shopping, t.screens.courses],
              ["ecran-session", 1595, home.sunday.session, t.screens.session],
            ] as const
          ).map(([name, height, alt, caption]) => (
            <figure key={name} className="flex flex-col gap-2">
              <div className="nb overflow-hidden">
                <Photo
                  name={name}
                  alt={alt}
                  width={840}
                  height={height}
                  sizes="(max-width: 899px) 50vw, 310px"
                  className="block h-80 min-[900px]:h-96 [&_img]:h-full [&_img]:w-full [&_img]:object-cover [&_img]:object-top"
                />
              </div>
              <figcaption className="t-small">{caption}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <Faq items={t.faq} />

      <section aria-labelledby="sources" className="flex flex-col gap-2">
        <SectionHead id="sources" title={t.sources.title} />
        <p className="t-small">{t.sources.intro}</p>
        <ul className="flex flex-wrap gap-x-5">
          {t.sources.links.map(([label, href]) => (
            <li key={href}>
              <a href={href} rel="nofollow" className="lnk t-small inline-flex min-h-11 items-center">
                {label}
              </a>
            </li>
          ))}
        </ul>
        <p className="t-small">{t.sources.trademark}</p>
      </section>
    </PageFrame>
  );
}
