import { SignupLink } from "@/components/associations/Track";
import { Icon } from "@/components/landing/Icon";
import { associationsFr } from "@/i18n/associations";

const t = associationsFr.hero;

/** Hero de /associations (styles : associations.css), figé sur son état final : la page reste statique, sans JavaScript. */
export function AssoHero() {
  const [w1, w2, w3] = t.words;
  const p = t.phone;
  return (
    <section className="lp-sec" style={{ background: "var(--banane)", color: "var(--ink)" }}>
      <div className="lp-wrap">
        <h1 className="sr-only">{t.title}</h1>
        <div className="hero">
          <span className="sticker" aria-hidden="true">
            {t.sticker}
          </span>
          <p className="lp-giant hero-word hw-p1" aria-hidden="true">
            <span className="lp-giant hero-word hw-1">{w1}</span>{" "}
            <span className="lp-giant hero-word lp-box hw-2 on">
              <i className="m-strike on" style={{ background: "var(--blue)" }} />
              <span className="lp-t">{w2}</span>
            </span>
          </p>
          <p className="lp-giant hero-word hw-p2" aria-hidden="true">
            <span className="lp-giant hero-word lp-box hw-4 on">
              <i className="m-strike on" style={{ background: "var(--violet-strong)" }} />
              <span className="lp-t">{w3}</span>
            </span>
          </p>
          <div className="hero-cta">
            <p>{t.intro}</p>
            <SignupLink href="/asso/inscription" className="btn btn--dark btn--lg">
              {t.cta}
              <Icon name="arrow" className="ic" />
            </SignupLink>
            <a href="#presentation" className="lnk t-ui">
              {t.secondary}
            </a>
          </div>
          <div className="card hero-load" aria-hidden="true">
            <div className="flex items-baseline justify-between gap-3">
              <p className="t-label">{t.load}</p>
              <p className="t-kicker">{t.loadLevel}</p>
            </div>
            <div className="meter">
              <div className="m-bar" style={{ transform: "scaleX(0)" }} />
            </div>
            <ul className="worries">
              {t.worries.map((w) => (
                <li key={w} className="t-ui worry">
                  {w}
                  <span className="m-strike on" />
                </li>
              ))}
            </ul>
          </div>
          <div className="hero-ph">
            <div className="phone" aria-hidden="true">
              <div className="phone-screen">
                <div className="asso-ph">
                  <header className="flex flex-col gap-1 border-b-[length:var(--bw)] border-line pb-3.5">
                    <p className="t-kicker">{p.kicker}</p>
                    <p className="t-1">{p.name}</p>
                    <p className="t-small muted">
                      {p.code}
                      <b className="mono">{p.codeValue}</b>
                    </p>
                  </header>
                  <div className="asso-ph-stats">
                    <div className="card">
                      <p className="t-label">{p.families}</p>
                      <p className="t-1">{p.familiesValue}</p>
                    </div>
                    <div className="card">
                      <p className="t-label">{p.subscribed}</p>
                      <p className="t-1">{p.subscribedValue}</p>
                    </div>
                  </div>
                  <div className="card tone-banane">
                    <p className="t-label">{p.payout}</p>
                    <p className="t-hero asso-ph-amount">{p.payoutValue}</p>
                    <p className="t-small">{p.payoutDate}</p>
                  </div>
                  <div className="card tone-surface">
                    <p className="t-kicker">{p.menus}</p>
                    <p className="t-3">{p.menusValue}</p>
                    <p className="t-small muted">{p.menusNote}</p>
                  </div>
                  <div className="card tone-surface">
                    <p className="t-kicker">{p.kit}</p>
                    <p className="t-3">{p.kitValue}</p>
                    <p className="t-small muted">{p.kitNote}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
