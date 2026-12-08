import Link from "next/link";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import { buttonClass, type ButtonVariant } from "@/components/ui/Button";
import { Faq } from "@/components/ui/Extras";
import { Icon } from "@/components/ui/Icon";
import { RecipeImage } from "@/components/ui/RecipeImage";
import { home, landingExample as ex, plusRound, shoppingCount } from "@/i18n/landing";
import { FEATURES } from "@/lib/features";
import { RECIPES } from "@/seo/catalog";
import { recipePhoto } from "@/seo/images";
import { Hero, StepPhone } from "./Hero";

const SIGNUP = "/login?mode=inscription";
const photos = ex.recipesList.map((r) => recipePhoto(r.id, r.name));
const kindCount = (kind: string) => RECIPES.filter((r) => r.kind === kind).length;
const vars = (v: Record<string, string | number>) => v as CSSProperties;

/** Chiffres en Space Mono (règle du DS) : « 21,89 € d'économie » → <mono>21,89 €</mono> d'économie. */
const nums = (text: string) =>
  text.split(/(\d+(?:[\s,]\d+)*(?:\s€)?)/).map((part, i) => (i % 2 ? <span key={i} className="mono">{part}</span> : part));

/** « 3 pavés de 125 g » → « 3 × 125 g », « 1 sachet de 500 g » → « 500 g » (largeur du ticket). */
const shortQty = (qty: string) => qty.replace(/^(\d+) \D+ de (.+)$/, (_, n: string, x: string) => (n === "1" ? x : `${n} × ${x}`));
const ticketLine = (item: string) => item.split(/\s:\s/) as [string, string];

function Cta({
  href = SIGNUP,
  variant = "dark",
  className = "",
  children,
}: {
  href?: string;
  variant?: ButtonVariant;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={buttonClass({ variant, size: "lg", className })}>
      {children}
      <Icon name="arrowRight" className="size-5" />
    </Link>
  );
}

function Title({ pill, title, outline, light = false }: { pill: ReactNode; title: ReactNode; outline: string; light?: boolean }) {
  return (
    <h2 className="flex flex-col gap-3">
      {pill}
      <span className="lp-giant hero-word">{title}</span>
      <span className={`lp-giant hero-word ${light ? "lp-out-light" : "lp-out"}`}>{outline}</span>
    </h2>
  );
}

const STEPS = [
  { copy: home.steps.menu, bg: "var(--violet)", ink: "var(--on-violet)", clock: [0.4, 3.1, 3.0] },
  { copy: home.steps.courses, bg: "var(--green)", ink: "var(--on-fill)", clock: [3.6, 2.5, 6.0] },
  { copy: home.steps.session, bg: "var(--peach)", ink: "var(--on-fill)", clock: [6.2, 2.9, 9.0] },
] as const;

export function Home() {
  const { nav, hero, statement, catalogue: cat, proof, pricing, asso, faq, final, footer } = home;
  const meat = ex.shopping[0];
  const grocery = ex.shopping.find((a) => a.aisle === "Épicerie")!;
  const shown = [...meat.items.map(ticketLine)];
  const groceryShown = grocery.items.slice(0, 2).map(ticketLine);
  const band = hero.band(plusRound(RECIPES.length));
  // Le hero est un composant client : seulement des valeurs sérialisables (pas la fonction `band`).
  const { sticker, words, lead, cta, load, loadLevels, worries } = hero;
  const heroCopy = { sticker, words, lead, cta, load, loadLevels, worries };

  return (
    <>
      <header className="lp-head">
        <div className="lp-wrap">
          <Link href="/" className="logo" aria-label="Fin Prêt, accueil">
            <span className="logo-mark" aria-hidden="true">
              <Icon name="pot" className="ic" />
            </span>
            Fin Prêt
          </Link>
          <span className="lp-pill only-d">{nav.pill}</span>
          <div className="flex items-center gap-2">
            <Link href="/login" className={buttonClass({ variant: "ghost", size: "sm", className: "only-d" })}>
              {nav.login}
            </Link>
            <Link href={SIGNUP} className={buttonClass({ variant: "dark", size: "sm" })}>
              {nav.start}
            </Link>
          </div>
        </div>
      </header>

      <main id="contenu" className="lp-defer">
        <section className="lp-sec" style={{ background: "var(--banane)", color: "var(--ink)" }}>
          <div className="lp-wrap">
            <h1 className="sr-only">{hero.h1}</h1>
            <Hero copy={heroCopy} photos={photos} href={SIGNUP} />
          </div>
          <div className="band" aria-hidden="true">
            <div className="band-mq">
              {[0, 1, 2, 3].map((copy) =>
                band.map((label) => (
                  <Fragment key={`${copy}-${label}`}>
                    <span className="t-label">{label}</span>
                    <b className="t-label">●</b>
                  </Fragment>
                )),
              )}
            </div>
          </div>
        </section>

        <section className="lp-sec" style={{ background: "var(--bg)", color: "var(--ink)" }}>
          <div className="lp-wrap flex flex-col gap-8 pt-[88px] pb-24">
            <span className="lp-pill">{statement.pill}</span>
            <h2 className="kin">
              {statement.words.map((w, i) => (
                <Fragment key={i}>
                  {typeof w === "string" ? (
                    <span className="w" style={vars({ "--i": i })}>
                      {w}
                    </span>
                  ) : (
                    <span className="w lp-box" style={vars({ "--i": i, color: w[2] })}>
                      <i style={{ background: w[1] }} />
                      <span className="lp-t">{w[0]}</span>
                    </span>
                  )}{" "}
                </Fragment>
              ))}
            </h2>
            <Cta className="self-start">{statement.cta}</Cta>
          </div>
        </section>

        {STEPS.map(({ copy, bg, ink, clock: [from, span, rest] }, i) => (
          <section key={copy.word} className="lp-sec" style={{ background: bg, color: ink }}>
            <div className="lp-wrap word-row">
              <div>
                <span className="lp-pill" style={i === 0 ? { background: "var(--surface)", color: "var(--ink)" } : undefined}>
                  {copy.pill}
                </span>
                <h2 className="lp-giant word-big lp-slide">{copy.word}</h2>
                <p className={`lp-lead ${i === 0 ? "font-bold" : ""}`}>{copy.lead}</p>
                {"control" in copy && <p className="lp-lead lp-control">{copy.control}</p>}
                {"cta" in copy && <Cta className="self-start">{copy.cta}</Cta>}
              </div>
              <StepPhone from={from} span={span} rest={rest} photos={photos} />
            </div>
          </section>
        ))}

        <section className="lp-sec" style={{ background: "var(--pink)", color: "var(--on-fill)" }}>
          <div className="lp-wrap flex flex-col gap-10 pt-[88px] pb-[104px]">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <Title
                pill={<span className="lp-pill">{cat.pill}</span>}
                title={cat.title(plusRound(RECIPES.length))}
                outline={cat.outline}
              />
              <Cta href="/recettes" variant="outline" className="!bg-surface !text-ink">
                {cat.cta}
              </Cta>
            </div>
            <ul className="fan">
              {cat.cards.map((card) => {
                const photo = recipePhoto(card.id, card.name);
                return (
                  <li key={card.kind} className="card" style={{ background: card.tone, color: card.ink }}>
                    <p className="t-label text-base">{card.label}</p>
                    {photo && <RecipeImage photo={photo} sizes="(min-width: 900px) 25vw, 45vw" />}
                    <p className="num-l">{plusRound(kindCount(card.kind))}</p>
                    <p className="text-base font-bold">{card.text}</p>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        <section className="lp-sec" style={{ background: "var(--blue)", color: "var(--on-fill)" }}>
          <div className="lp-wrap proof pt-[88px] pb-[104px]">
            <div className="flex flex-col gap-6">
              <Title pill={<span className="lp-pill">{proof.pill}</span>} title={proof.title} outline={proof.outline} />
              <p className="lp-lead">{proof.lead}</p>
              <dl className="stats">
                {proof.stats.map((s) => (
                  <div key={s.label}>
                    <dt className="t-kicker">{s.label}</dt>
                    <dd className="num-l">{s.n}</dd>
                  </div>
                ))}
              </dl>
              <Cta className="self-start">{proof.cta}</Cta>
            </div>
            <div className="printer">
              <div className="printer-slot" aria-hidden="true" />
              <div className="printer-clip">
                <div className="ticket">
                  <p className="c h text-base tracking-[.1em]">{proof.ticket.head.toUpperCase()}</p>
                  <p className="c">{proof.ticket.week}</p>
                  {[
                    [meat.aisle, shown],
                    [grocery.aisle, groceryShown],
                  ].map(([aisle, lines], a) => (
                    <Fragment key={aisle as string}>
                      <p className={`h ${a ? "" : "sep"}`}>{(aisle as string).toUpperCase()}</p>
                      {(lines as [string, string][]).map(([name, qty]) => (
                        <p key={name} className="r">
                          <span>{name}</span>
                          <span>{shortQty(qty)}</span>
                        </p>
                      ))}
                    </Fragment>
                  ))}
                  <p>{proof.ticket.more(shoppingCount - shown.length - groceryShown.length)}</p>
                  <p className="r sep">
                    <span>{proof.ticket.recipes}</span>
                    <span>{ex.recipes}</span>
                  </p>
                  <p className="r">
                    <span>{proof.ticket.session}</span>
                    <span>{proof.stats[1].n}</span>
                  </p>
                  <p className="r sep h text-lg">
                    <span>{proof.ticket.ready.toUpperCase()}</span>
                    <span>{ex.meals}</span>
                  </p>
                  <p className="r h">
                    <span>{proof.ticket.toDecide}</span>
                    <span>0</span>
                  </p>
                  <p className="c mt-2">{proof.ticket.bye.toUpperCase()}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          id="tarifs"
          className="lp-sec"
          style={{ background: "var(--violet-strong)", color: "var(--on-violet)" }}
        >
          <div className="lp-wrap flex flex-col gap-14 pt-[88px] pb-[120px]">
            <Title
              light
              pill={
                <span className="lp-pill" style={{ background: "var(--banane)", color: "var(--ink)" }}>
                  {pricing.pill}
                </span>
              }
              title={
                <>
                  <span className="mono">{pricing.days}</span> {pricing.title}
                </>
              }
              outline={pricing.outline}
            />
            <div className="plans">
              {pricing.plans.map((plan) => {
                const star = "badge" in plan;
                return (
                  <article key={plan.name} className={`card lp-rise ${star ? "plan-star" : ""}`}>
                    {star && <span className="sticker tone-pink wob">{plan.badge}</span>}
                    <h3 className="t-label">{plan.name}</h3>
                    <p className="price">
                      <span>{plan.price}</span>
                      <span className="t-ui">{plan.per}</span>
                    </p>
                    <p className="t-kicker">{plan.note}</p>
                    <ul className="t-body">
                      {plan.items.map((item) => (
                        <li key={item} className="check-li">
                          <span className="check-ic" aria-hidden="true">
                            <Icon name="check" className="size-4" />
                          </span>
                          <span>{nums(item)}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-auto pt-2">
                      <Link href={SIGNUP} className={buttonClass({ variant: star ? "dark" : "outline" })}>
                        {plan.cta}
                        {star && <Icon name="arrowRight" className="size-5" />}
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {FEATURES.associations && (
          <section className="lp-sec" style={{ background: "var(--banane)", color: "var(--on-banane)" }}>
            <div className="lp-wrap flex flex-col gap-9 pt-[88px] pb-[104px]">
              <Title pill={<span className="lp-pill">{asso.pill}</span>} title={asso.title} outline={asso.outline} />
              <p className="lp-lead max-w-[720px] text-[19px]">{asso.lead}</p>
              <div className="asso">
                <article className="card lp-rise">
                  <p className="t-kicker">{asso.offer.kicker}</p>
                  <p className="num-l whitespace-nowrap">{asso.offer.big}</p>
                  <h3 className="t-3">{asso.offer.title}</h3>
                  <p className="t-body">{asso.offer.text.map((s, i) => (i % 2 ? <span key={i} className="mono">{s}</span> : s))}</p>
                </article>
                <article className="card lp-rise">
                  <p className="t-kicker">{asso.canteen.kicker}</p>
                  <h3 className="t-3">{asso.canteen.title}</h3>
                  <p className="t-body">{asso.canteen.text}</p>
                </article>
                <article className="card lp-rise">
                  <p className="t-kicker">{asso.kit.kicker}</p>
                  <div className="kit" aria-hidden="true">
                    <p className="t-label">{asso.kit.band}</p>
                    <div>
                      <p className="t-small font-bold">{asso.kit.line}</p>
                      <p
                        className="t-small px-2 py-1.5 font-bold"
                        style={{ background: "var(--kit-offer)", color: "var(--on-kit-offer)", border: "var(--bw) solid var(--line)" }}
                      >
                        {asso.kit.offer}
                      </p>
                      <p className="t-kicker px-1.5 py-1" style={{ border: "var(--bw) dashed var(--kit-annot)", color: "var(--kit-annot)" }}>
                        {asso.kit.code}
                      </p>
                    </div>
                  </div>
                  <p className="t-body">{asso.kit.text}</p>
                </article>
              </div>
              <div className="lp-actions">
                <Cta href="/associations">{asso.cta}</Cta>
                <Link href={SIGNUP} className={buttonClass({ variant: "outline", size: "lg" })}>
                  {asso.code}
                </Link>
              </div>
            </div>
          </section>
        )}

        <section className="lp-sec" style={{ background: "var(--surface)", color: "var(--ink)" }}>
          <div className="lp-wrap flex flex-col gap-4 pt-20 pb-[88px]" style={{ maxWidth: 1000 }}>
            <h2 className="t-1 mb-4">{faq.title}</h2>
            {faq.items.map((item, i) => (
              <Faq key={item.q} question={item.q} defaultOpen={i === 0}>
                {item.a}
              </Faq>
            ))}
            <Link href="/faq" className="lnk self-start">
              {faq.more}
            </Link>
          </div>
        </section>
      </main>

      <footer className="foot overflow-hidden" style={{ background: "var(--violet-strong)", color: "var(--on-violet)" }}>
        <div className="lp-wrap flex flex-col gap-7 pt-[88px]">
          <h2 className="lp-giant hero-word max-w-[1000px]">{final.title}</h2>
          <div className="lp-actions">
            <Cta variant="primary">{final.cta}</Cta>
            <Link href="/login" className="t-ui inline-flex min-h-11 items-center underline">
              {final.login}
            </Link>
          </div>
          <nav aria-label={footer.nav} className="mt-6 border-t-[length:var(--bw)] border-[var(--on-violet)] pt-5">
            {[...footer.explore, ...(FEATURES.associations ? footer.links : [])].map((l) => (
              <Link key={l.href} href={l.href} className="t-ui inline-flex min-h-11 items-center">
                {l.label}
              </Link>
            ))}
          </nav>
          <nav aria-label={footer.legal}>
            {footer.legalLinks.map((l) => (
              <Link key={l.href} href={l.href} className="t-small inline-flex min-h-11 items-center">
                {l.label}
              </Link>
            ))}
          </nav>
          <p aria-hidden="true" className="foot-word">
            {[...final.wordmark].map((ch, i) =>
              ch === " " ? (
                " "
              ) : (
                <span key={i} className="fl" style={vars({ "--i": i })}>
                  {ch}
                </span>
              ),
            )}
          </p>
        </div>
      </footer>
      <div className="cta-bar">
        <span className="t-small font-bold">{final.bar}</span>
        <Link href={SIGNUP} className={buttonClass({ variant: "primary", size: "sm" })}>
          {final.barCta}
          <Icon name="arrowRight" className="size-4" />
        </Link>
      </div>
    </>
  );
}
