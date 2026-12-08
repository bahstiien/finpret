import type { Metadata } from "next";
import Link from "next/link";
import { AssoHero } from "@/components/associations/AssoHero";
import { JsonLd } from "@/components/associations/JsonLd";
import { LeadForm } from "@/components/associations/LeadForm";
import { PublicFooter, PublicHeader } from "@/components/associations/PublicShell";
import { Simulator } from "@/components/associations/Simulator";
import { SignupLink, Track } from "@/components/associations/Track";
import { Icon } from "@/components/landing/Icon";
import { associationsFr, SITE_URL } from "@/i18n/associations";
import { nb } from "@/lib/typography";
import "@/styles/home.css";
import "@/styles/associations.css";

const t = associationsFr;
const URL = `${SITE_URL}/associations`;

// Page entièrement statique : HTML complet sans JavaScript (SPEC_JANVIER §8 bis A). Seuls le simulateur et le formulaire sont interactifs.
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: { absolute: t.meta.title },
  description: t.meta.description,
  alternates: { canonical: URL },
  openGraph: {
    title: t.meta.title,
    description: t.meta.description,
    url: URL,
    locale: "fr_FR",
    type: "website",
    siteName: "Fin Prêt",
  },
  twitter: { card: "summary_large_image", title: t.meta.title, description: t.meta.description },
};

const wrap = "mx-auto w-full max-w-[1240px] px-4 min-[900px]:px-10";

function SectionHead({ n, id, title }: { n: string; id: string; title: string }) {
  return (
    <div className="sh">
      <span className="sh-tag">{n}</span>
      <h2 id={id} className="t-1">
        {nb(title)}
      </h2>
      <span className="rule" />
    </div>
  );
}

export default function AssociationsPage() {
  const structured = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "Fin Prêt",
      url: SITE_URL,
      logo: `${SITE_URL}/icons/icon-512.png`,
    },
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: t.meta.title,
      description: t.meta.description,
      url: URL,
      inLanguage: "fr",
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: t.faq.items.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: t.breadcrumbs.home, item: SITE_URL },
        { "@type": "ListItem", position: 2, name: t.breadcrumbs.associations, item: URL },
      ],
    },
  ];
  return (
    <>
      {structured.map((d, i) => (
        <JsonLd key={i} data={d} />
      ))}
      <Track event="asso_landing_view" />
      <PublicHeader />
      <main id="contenu">
        <AssoHero />

        <section aria-labelledby="comment" className="bg-surface">
          <div className={`${wrap} flex flex-col gap-7 py-14`}>
            <SectionHead n="01" id="comment" title={t.how.title} />
            <ol className="asso-steps">
              {t.how.steps.map((s, i) => (
                <li key={s.text} className="asso-step">
                  <span className="asso-num">{String(i + 1).padStart(2, "0")}</span>
                  <Icon name={s.icon} className="ic-lg" />
                  <p className="t-ui">{nb(s.text)}</p>
                </li>
              ))}
            </ol>
            <p className="card tone-banane t-ui !shadow-none">{nb(t.families.benefit)}</p>
          </div>
        </section>

        <section aria-labelledby="simulateur" className="border-t-[length:var(--bw)] border-line">
          <div className={`${wrap} flex flex-col gap-7 py-14`}>
            <SectionHead n="02" id="simulateur" title={t.simulator.title} />
            <div className="asso-2col">
              <ul className="flex flex-col gap-4 self-center">
                {t.reassure.map((c) => (
                  <li key={c} className="flex items-start gap-3">
                    <Icon name="check" className="ic shrink-0" />
                    <span className="t-body">{nb(c)}</span>
                  </li>
                ))}
              </ul>
              <Simulator />
            </div>
          </div>
        </section>

        <section aria-labelledby="faq" className="border-t-[length:var(--bw)] border-line bg-surface">
          <div className={`${wrap} flex max-w-[1000px] flex-col gap-5 py-14`}>
            <SectionHead n="03" id="faq" title={t.faq.title} />
            {t.faq.shown.map((idx, i) => {
              const f = t.faq.items[idx]!;
              return (
                <details key={f.q} className="faq" open={i === 0}>
                  <summary>
                    {nb(f.q)}
                    <Icon name="chevron" className="ic" />
                  </summary>
                  <div className="faq-body">{nb(f.a)}</div>
                </details>
              );
            })}
            <Link href="/associations/comment-ca-marche" className="btn btn--outline btn--sm self-start">
              {t.footer.howItWorks}
              <Icon name="arrow" className="ic" />
            </Link>
          </div>
        </section>

        <section aria-labelledby="final" className="tone-violet border-t-[length:var(--bw)] border-line">
          <div className={`${wrap} asso-2col py-14`}>
            <div className="flex flex-col items-start gap-5">
              <h2 id="final" className="t-hero asso-final">
                {nb(t.final.title)}
              </h2>
              <SignupLink href="/asso/inscription" className="btn btn--primary btn--lg">
                {t.final.cta}
                <Icon name="arrow" className="ic" />
              </SignupLink>
              <p className="t-ui">{t.final.note}</p>
            </div>
            <LeadForm />
          </div>
        </section>
      </main>
      <PublicFooter />
    </>
  );
}
