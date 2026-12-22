import Image from "next/image";
import Link from "next/link";
import type { ComponentProps, CSSProperties } from "react";
import { buttonClass } from "@/components/ui/Button";
import { home } from "@/i18n/landing";
import { FEATURES } from "@/lib/features";
import { slugOf } from "@/seo/catalog";
import { SIGNUP_PATH } from "@/seo/config";
import { HomeMotion } from "./HomeMotion";

const vars = (v: Record<string, number>) => v as CSSProperties;

function Cta() {
  return (
    <Link href={SIGNUP_PATH} className={buttonClass()}>
      {home.cta}
    </Link>
  );
}

/** Le bouton et l'offre d'essai, côte à côte. */
function Action() {
  const [days, offered, noCard] = home.offer;
  return (
    <div className="action">
      <Cta />
      <p>
        <span className="n">{days}</span> {offered} <span className="bloc">{noCard}</span>
      </p>
    </div>
  );
}

/** Titre écrit sur deux lignes. */
function Lines({ id, lines }: { id: string; lines: readonly [string, string] }) {
  return (
    <h2 id={id}>
      <span>{lines[0]}</span> <span>{lines[1]}</span>
    </h2>
  );
}

const { week } = home;
type Dish = keyof typeof week.dishes;
/** `again` : la recette a déjà été servie plus tôt dans la semaine (sa seconde assiette part de sous la première). */
const days = week.days.map(([name, ...dishes], d) => ({
  name,
  meals: dishes.map((dish, m) => ({
    dish,
    label: `${m ? week.dinner : week.lunch}\u00a0: ${week.dishes[dish].name}`,
    href: `/recettes/${slugOf(week.dishes[dish].id)}`,
    again: week.days.slice(0, d).some((day) => (day as readonly string[]).includes(dish)),
  })),
}));

function Week() {
  return (
    <ol className="sem" aria-label={week.label}>
      {days.map(({ name, meals }, d) => (
        <li key={name} className="jour" style={vars({ "--j": d })}>
          <div className="mots">
            <div className={d ? undefined : "tete"}>
              <h2>{name}</h2>
              {d === 0 && (
                <span className="ex">
                  {week.note[0]} <span className="bloc">{week.note[1]}</span>
                </span>
              )}
              <p>
                {meals.map((m) => (
                  <Link key={m.label} href={m.href} prefetch={false} className={`nom ${m.dish}`}>
                    {m.label}
                  </Link>
                ))}
              </p>
            </div>
          </div>
          {/* Le lien est déjà nommé à gauche : l'assiette agrandit la zone de clic, sans le répéter aux lecteurs d'écran. */}
          {meals.map((m, i) => (
            <Link
              key={m.label}
              href={m.href}
              prefetch={false}
              className={`plat ${m.dish} ${m.again ? "bis" : ""}`}
              style={vars({ "--m": i })}
              tabIndex={-1}
              aria-hidden="true"
            >
              <Plate dish={m.dish} />
            </Link>
          ))}
        </li>
      ))}
    </ol>
  );
}

/**
 * Photo de `public/accueil`, déjà déclinée en 400, 500 et 800 px (AVIF, sinon WebP). Pas de `next/image` ici : dans
 * Next 15, un visiteur qui part pendant la première préparation d'une photo la bloque pour tous jusqu'au redémarrage.
 */
function Photo({ name, alt, className, sizes, ...img }: ComponentProps<"img"> & { name: string; alt: string }) {
  const srcSet = [400, 500, 800].map((w) => `/accueil/${name}-${w}.avif ${w}w`).join(", ");
  return (
    <picture className={className}>
      <source type="image/avif" srcSet={srcSet} sizes={sizes} />
      <img src={`/accueil/${name}.webp`} alt={alt} loading="lazy" decoding="async" {...img} />
    </picture>
  );
}

function Plate({ dish }: { dish: Dish }) {
  return <Photo name={dish} alt="" width={1000} height={1000} sizes="(max-width: 899px) 60vw, 26vw" loading="eager" />;
}

export function Home() {
  const { nav, hero, sunday, evening, pricing, faq, footer } = home;
  return (
    <div className="ac">
      <header className="tete-page">
        <Link href="/" className="logo" aria-label={nav.home}>
          <Image src="/brand/finpret-symbole.svg" alt="" width={32} height={32} unoptimized />
          Fin Prêt
        </Link>
        <Link href="/login" className="lien">
          {nav.login}
        </Link>
      </header>

      <main id="contenu">
        <div className="haut">
          <div className="txt">
            <h1>
              {hero.h1.map(([a, b]) => (
                <span key={a}>
                  <span>{a}</span> <span>{b}</span>{" "}
                </span>
              ))}
            </h1>
            <div className="sous">
              <p className="chapo">
                {hero.lead[0]} <span className="bloc">{hero.lead[1]}</span>
              </p>
              <Action />
            </div>
          </div>
          <div className="scene">
            <Week />
            <div className="bande">
              <Action />
            </div>
          </div>
        </div>

        <section className="s dimanche" aria-labelledby="t-dimanche">
          <div>
            <Lines id="t-dimanche" lines={sunday.title} />
            <p className="lead">{sunday.lead}</p>
          </div>
          <div className="ecrans" data-anime>
            <div className="ecran">
              <Photo name="ecran-courses" alt={sunday.shopping} width={840} height={1818} sizes="(max-width: 767px) 50vw, 250px" />
              <i className="coches" />
            </div>
            <Photo
              className="ecran"
              name="ecran-session"
              alt={sunday.session}
              width={840}
              height={1595}
              sizes="(max-width: 767px) 50vw, 250px"
            />
            <Photo className="assiette" name="pates" alt={sunday.dish} width={1000} height={1000} sizes="(max-width: 767px) 37vw, 185px" />
          </div>
        </section>

        <section className="s soir" aria-labelledby="t-soir">
          <div>
            <Lines id="t-soir" lines={evening.title} />
            <p className="lead">
              {evening.lead[0]} <span className="bloc">{evening.lead[1]}</span>
              {evening.lead[2]}
            </p>
          </div>
          <div className="tourne" data-anime>
            <Photo className="tour" name="bolo-seul" alt={evening.dish} width={1000} height={1000} sizes="(max-width: 599px) 72vw, 29vw" />
          </div>
        </section>

        <section className="s tarifs" aria-labelledby="t-tarifs">
          <h2 id="t-tarifs">{pricing.title}</h2>
          <div className="cote">
            <p className="lead">{pricing.lead}</p>
            <Cta />
          </div>
          <dl>
            {pricing.plans.map((p) => (
              <div key={p.name}>
                <dt>{p.name}</dt>
                <dd className="prix">{p.price}</dd>
                <dd>{p.text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="s questions" aria-labelledby="t-questions">
          <h2 id="t-questions">{faq.title}</h2>
          <div>
            {faq.items.map((f) => (
              <details key={f.q}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
            <p>
              <Link href="/faq" className="lien">
                {faq.more}
              </Link>
            </p>
          </div>
        </section>
      </main>

      <footer className="pied">
        <h2>
          {footer.title[0]} <span className="bloc">{footer.title[1]}</span>
        </h2>
        <div className="action">
          <Cta />
        </div>
        <nav aria-label={footer.nav}>
          {[...footer.explore, ...(FEATURES.associations ? footer.links : [])].map((l) => (
            <Link key={l.href} href={l.href}>
              {l.label}
            </Link>
          ))}
        </nav>
        <nav aria-label={footer.legal}>
          {footer.legalLinks.map((l) => (
            <Link key={l.href} href={l.href}>
              {l.label}
            </Link>
          ))}
        </nav>
      </footer>
      <HomeMotion />
    </div>
  );
}
