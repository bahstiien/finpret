import Image from "next/image";
import { Difficulty } from "@/components/ui/Extras";
import { Icon, type IconName } from "@/components/ui/Icon";
import { homePhone as c, landingExample as ex, shoppingCount } from "@/i18n/landing";
import type { RecipePhoto } from "@/seo/images";

/** Photos des recettes de la semaine d'exemple, dans l'ordre de `landingExample.recipesList`. */
export type PhonePhotos = readonly (RecipePhoto | null)[];

/*
 * Les vrais écrans mobiles de l'app (Semaine, Courses, Session) à 390 px, réduits. Décor : aria-hidden et inert.
 * Histoire de 12 s : Semaine (planifiée) 0 → 3,6 · Courses 3,6 → 6,2 · Session 6,2 → 9,2 · Ce soir 9,2 → 11,6.
 */
const RESET = 11.6;
const live = (t: number, at: number) => t >= at && t < RESET;
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
const shopAt = (i: number) => 4.0 + 0.3 * i;
const taskAt = (i: number) => 6.6 + 0.4 * i;
const TAB_ICONS: IconName[] = ["menu", "compass", "basket", "fridge", "timer"];
const STEP = 3; // étape en cours de la session (index), sur ex.sessionSteps.length

function Box({ on, size }: { on: boolean; size: number }) {
  return (
    <span className="ph-box" style={{ width: size, height: size }}>
      <span className={`m-drop ${on ? "on" : ""}`}>
        <Icon name="check" className={size > 30 ? "size-6" : "size-4"} />
      </span>
    </span>
  );
}

function Account() {
  return (
    <div className="flex justify-end">
      <span className="iconbtn">
        <Icon name="user" className="size-5" />
      </span>
    </div>
  );
}

export function Phone({ t, photos }: { t: number; photos: PhonePhotos }) {
  const eat = t >= 9.2 && t < RESET;
  const page = t >= 9.2 ? 0 : t >= 6.2 ? 2 : t >= 3.6 ? 1 : 0;
  // Semaine : défile jusqu'au carrousel, puis glisse de jour en jour ; le soir, la carte du mercredi s'ouvre jusqu'au rappel.
  const day = t >= RESET ? 0 : eat ? 2 : t >= 2.4 ? 2 : t >= 1.6 ? 1 : 0;
  const semY = eat ? -380 : live(t, 0.8) ? -300 : 0;
  const itemCount = c.courses.aisles.reduce((n, [, items]) => n + items.length, 0);
  const got = Array.from({ length: itemCount }, (_, i) => shopAt(i)).filter((at) => live(t, at)).length;
  const timerOn = live(t, 7.8);
  const secs = timerOn ? Math.max(0, Math.round((t - 7.8) * 10)) : 0;
  const s = c.semaine;
  const k = c.session;
  let row = 0;

  return (
    <div className={`phone ${t >= RESET || t < 0.4 ? "m-reset" : ""}`} aria-hidden="true" inert>
      <div className="phone-screen">
        <div className="m-strip ph-pages" style={{ transform: `translateX(${-390 * page}px)` }}>
          <section className="ph-page">
            <div className="m-strip ph-scroll" style={{ transform: `translateY(${semY}px)` }}>
              <Account />
              <header className="flex justify-between gap-3 border-b-[length:var(--bw)] border-line pb-3.5">
                <div className="flex flex-col gap-1">
                  <p className="t-kicker">{s.kicker}</p>
                  <p className="t-1">{s.title}</p>
                  <p className="t-small muted">
                    {eat ? s.helloEat : s.helloPlan}
                    {eat && <b>{s.tonight}</b>}
                  </p>
                </div>
                <span className="iconbtn">
                  <Icon name="more" className="size-5" />
                </span>
              </header>
              {!eat && (
                <div className="card tone-peach flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <p className="t-kicker">{s.banner.kicker}</p>
                    <p className="t-2">{s.banner.title}</p>
                  </div>
                  <span className="btn btn--primary btn--lg">{s.banner.cta}</span>
                </div>
              )}
              <div className="seg">
                {s.seg.map((label, i) => (
                  <button key={label} type="button" aria-pressed={i === 0}>
                    {label}
                  </button>
                ))}
              </div>
              <div className="-mx-4 overflow-hidden px-4 pt-1 pb-2">
                <div className="m-strip flex gap-4" style={{ transform: `translateX(${-296 * day}px)` }}>
                  {s.week.map(([band, ...meals], i) => {
                    const today = eat && i === 2;
                    return (
                      <article key={band} className={`nb ph-day ${i === day ? "on" : ""} ${today ? "today" : ""}`}>
                        <p className="t-kicker ph-band">{today ? `${band} · ${s.today}` : band}</p>
                        {meals.map(([r, label, how]) => {
                          const photo = photos[r];
                          return (
                            <div key={label} className="ph-meal">
                              <span className="ph-photo" style={{ background: photo?.bg }}>
                                {photo && <Image src={photo.src} alt="" fill sizes="200px" />}
                              </span>
                              <div className="flex flex-col gap-1.5 p-3">
                                <p className="t-label">{label}</p>
                                <p className="t-3">{ex.recipesList[r].name}</p>
                                <p className="flex items-center gap-1.5">
                                  <Difficulty level={2} />
                                  <span className="t-small">{s.easy}</span>
                                </p>
                                <p className="t-small muted">{s.how[how]}</p>
                              </div>
                            </div>
                          );
                        })}
                        {today && (
                          <div className="ph-meal flex flex-col gap-2.5 p-3">
                            <p className="t-small">
                              <span className="t-label">{s.snack.label}</span> <b>{s.snack.name}</b>
                              {s.snack.parts}
                            </p>
                            <p className="nb-sm t-small flex items-start gap-2 p-2.5" style={{ background: "var(--yellow)" }}>
                              <Icon name="snow" className="size-4" />
                              <span>
                                <b>{s.thaw.lead}</b>
                                {s.thaw.text}
                              </span>
                            </p>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          <section className="ph-page">
            <div className="m-strip ph-scroll" style={{ transform: `translateY(${live(t, 4.75) ? -150 : 0}px)` }}>
              <Account />
              <header className="flex items-end justify-between gap-3">
                <div>
                  <p className="t-kicker muted">{c.courses.kicker}</p>
                  <p className="t-1">{c.courses.title}</p>
                </div>
                <span className="iconbtn">
                  <Icon name="basket" className="size-5" />
                </span>
              </header>
              <div className="card tone-courses flex flex-col gap-2">
                <p className="t-label">{c.courses.progress}</p>
                <p className="flex items-baseline gap-2.5">
                  <span className="mono text-[52px] leading-none font-bold">{got}</span>
                  <span className="t-ui mono">{c.courses.of(got)}</span>
                </p>
                <div className="meter" style={{ height: 22 }}>
                  <div
                    className="m-bar"
                    style={{ background: "var(--ink)", transform: `scaleX(${(got / shoppingCount).toFixed(2)})` }}
                  />
                </div>
              </div>
              <div className="seg">
                {c.courses.seg(got).map((label, i) => (
                  <button key={label} type="button" aria-pressed={i === 0}>
                    {label}
                  </button>
                ))}
              </div>
              <div className="card overflow-hidden !p-0">
                {c.courses.aisles.map(([aisle, items]) => {
                  const rows = items.map(([name, qty]) => ({ name, qty, on: live(t, shopAt(row++)) }));
                  return (
                    <div key={aisle}>
                      <p className="t-kicker ph-aisle">
                        <span>{aisle}</span>
                        <span className="mono">{`${rows.filter((r) => r.on).length}/${rows.length}`}</span>
                      </p>
                      {rows.map((r) => (
                        <div key={r.name} className="ph-row">
                          <Box on={r.on} size={28} />
                          <span className={`flex flex-col gap-0.5 ${r.on ? "ph-done" : ""}`}>
                            <span className="t-ui font-semibold">{r.name}</span>
                            <span className="mono t-small font-bold">{r.qty}</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="ph-page">
            <div className="ph-timerbar">
              <div className="nb-sm flex items-center gap-2.5 px-2.5 py-2" style={{ background: "var(--surface)" }}>
                <Icon name="timer" />
                <span className="flex flex-1 flex-col">
                  <b className="t-small">{k.oven.dish}</b>
                  <span className="t-small muted">{k.oven.where}</span>
                </span>
                <span className="mono t-ui">{mmss(62 * 60 + 14 - secs)}</span>
                <span className="btn btn--outline btn--sm">{k.oven.more}</span>
              </div>
            </div>
            <div
              className="m-strip flex flex-col gap-3.5 pt-[88px] pb-[120px]"
              style={{ transform: `translateY(${live(t, 7.6) ? -300 : 0}px)` }}
            >
              <div className="nb mx-4 flex items-center gap-3 px-4 py-3" style={{ background: "var(--peach)" }}>
                <div className="flex flex-1 flex-col gap-1">
                  <p className="t-kicker">{k.band}</p>
                  <p className="flex items-center gap-2">
                    <span className="t-ui">{k.step}</span>
                    <span className="pill tone-green">{k.onTime}</span>
                  </p>
                </div>
                <span className="iconbtn">
                  <Icon name="menu" className="size-5" />
                </span>
              </div>
              <div className="ph-steps" style={{ gridTemplateColumns: `repeat(${ex.sessionSteps.length}, minmax(0, 1fr))` }}>
                {ex.sessionSteps.map((step, i) => (
                  <span
                    key={step.at}
                    style={{ background: i < STEP ? "var(--ink)" : i === STEP ? "var(--banane)" : "var(--surface)" }}
                  />
                ))}
              </div>
              <div className="flex flex-col gap-3 px-4">
                <p className="flex items-center gap-2">
                  <span className="pill tone-chip">
                    <Icon name="pot" className="ic" />
                    {k.where}
                  </span>
                  <span className="t-kicker">{k.at}</span>
                </p>
                <p className="t-1">{k.title}</p>
                <p className="t-small muted">{k.meta}</p>
                <div className="card tone-yellow flex flex-col gap-1.5">
                  <p className="t-kicker">{k.need}</p>
                  <p className="t-small font-bold">{k.needs}</p>
                </div>
                <ul className="card !p-0">
                  {k.tasks.map((task, i) => {
                    const on = live(t, taskAt(i));
                    return (
                      <li key={task} className="ph-task">
                        <Box on={on} size={36} />
                        <span className={on ? "ph-done" : ""}>{task}</span>
                      </li>
                    );
                  })}
                </ul>
                <div className="card tone-peach flex flex-col items-center gap-3">
                  <p className="num-xl">{mmss(25 * 60 - secs)}</p>
                  <span className={`btn btn--primary btn--lg w-full ${timerOn ? "is-disabled" : ""}`}>
                    <Icon name="timer" className="ic" />
                    {timerOn ? k.launched : k.launch}
                  </span>
                </div>
              </div>
            </div>
            <div className="ph-next">
              <span className="btn btn--outline btn--lg">
                <Icon name="arrowBack" className="ic" />
              </span>
              <span className={`btn btn--lg ${live(t, taskAt(2)) ? "btn--primary" : "btn--dark"}`}>
                {k.next}
                <Icon name="chevronRight" className="ic" />
              </span>
            </div>
          </section>
        </div>

        {page !== 2 && (
          <div className="phone-tabs">
            <div className="tabbar">
              {c.tabs.map((label, i) => (
                <span key={label} className="tab" aria-current={(page === 1 ? 2 : 0) === i ? "page" : undefined}>
                  <Icon name={TAB_ICONS[i]!} className="ic" />
                  <span>{label}</span>
                  {i === 2 && page !== 1 && <span className="dot" />}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className={`ph-notif m-drop ${live(t, 9.9) ? "on" : ""}`}>
          <Icon name="snow" />
          <span className="flex flex-col gap-0.5">
            <b className="t-small">{c.notif.title}</b>
            <span className="t-small">{c.notif.text}</span>
          </span>
        </div>
      </div>
    </div>
  );
}
