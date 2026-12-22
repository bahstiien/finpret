import Link from "next/link";
import { associationsFr } from "@/i18n/associations";
import { SeoHeader } from "@/components/seo/Shell";

const t = associationsFr;

const NAV = [
  ["/associations", t.nav.associations],
  ["/associations/comment-ca-marche", t.nav.how],
] as const;

/**
 * En-tête des pages publiques des associations : lien d'évitement, puis l'en-tête public commun.
 */
export function PublicHeader({ signup = true }: { signup?: boolean }) {
  return (
    <>
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:btn focus:btn--primary"
      >
        {t.nav.skip}
      </a>
      <SeoHeader nav={NAV} cta={signup ? { href: "/asso/inscription", label: t.nav.signup } : null} />
    </>
  );
}

/** Pied de page commun aux pages publiques : liens internes (maillage) et pages légales. */
export function PublicFooter() {
  const f = t.footer;
  const links = [
    ["/associations", f.associations],
    ["/associations/comment-ca-marche", f.howItWorks],
    ["/mentions-legales", f.legal],
    ["/cgu", f.cgu],
    ["/cgv", f.cgv],
    ["/confidentialite", f.privacy],
    ["/partenariat-associations", f.partnership],
  ] as const;
  return (
    <footer className="border-t-[length:var(--bw)] border-line bg-surface">
      <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-4 px-4 py-8 min-[900px]:px-10">
        <nav aria-label="Liens du pied de page">
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {links.map(([href, label]) => (
              <li key={href}>
                <Link href={href} className="lnk t-small inline-flex min-h-11 items-center">
                  {label}
                </Link>
              </li>
            ))}
            <li>
              <a href={`mailto:${f.contact}`} className="lnk t-small inline-flex min-h-11 items-center">
                {f.contact}
              </a>
            </li>
          </ul>
        </nav>
        <p className="mono t-small font-bold">finpret.app</p>
      </div>
    </footer>
  );
}
