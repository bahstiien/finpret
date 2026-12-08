"use client";

import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Phone, type PhonePhotos } from "./Phone";
import { useStoryClock } from "./useStoryClock";

/* Même chronologie que le téléphone : chaque geste de l'app (case cochée, étape faite, boîte rangée) allège la charge. */
const RESET = 11.6;
const live = (t: number, at: number) => t >= at && t < RESET;
const range = (n: number, start: number, step: number) => Array.from({ length: n }, (_, i) => start + step * i);
const EVENTS = [...range(10, 0.8, 0.25), ...range(5, 4.0, 0.3), ...range(4, 6.5, 0.35), ...range(10, 7.8, 0.1), 10.2];
const WORRY_AT = [3.2, 5.5, 8.9, 10.0];

export type HeroCopy = {
  sticker: string;
  words: readonly string[];
  lead: string;
  cta: string;
  load: string;
  loadLevels: readonly string[];
  worries: readonly string[];
};

export function Hero({ copy, photos, href }: { copy: HeroCopy; photos: PhonePhotos; href: string }) {
  const [ref, t] = useStoryClock(0, 12, 11);
  const load = 1 - EVENTS.filter((at) => live(t, at)).length / EVENTS.length;
  const level = load > 0.66 ? 0 : load > 0.33 ? 1 : load > 0 ? 2 : 3;
  // « Soir ? » se remplit quand les boîtes sont rangées ; « Prêt. » s'encadre avec le rappel du soir.
  const soir = live(t, 8.8);
  const pret = live(t, 10.2);
  const [w1, w2, w3, w4] = copy.words;

  return (
    <div ref={ref} className={`hero ${t >= RESET || t < 0.4 ? "m-reset" : ""}`}>
      <span className="sticker" aria-hidden="true">
        {copy.sticker}
      </span>
      <p className="lp-giant hero-word hw-p1" aria-hidden="true">
        <span className="lp-giant hero-word hw-1">{w1}</span>{" "}
        <span className={`lp-giant hero-word lp-box hw-2 ${soir ? "on" : "hw-out"}`}>
          <i className={`m-strike ${soir ? "on" : ""}`} style={{ background: "var(--blue)" }} />
          <span className="lp-t">{w2}</span>
        </span>
      </p>
      <p className="lp-giant hero-word hw-p2" aria-hidden="true">
        <span className="lp-giant hero-word hw-3">{w3}</span>{" "}
        <span className={`lp-giant hero-word lp-box hw-4 ${pret ? "on" : "hw-out"}`}>
          <i className={`m-strike ${pret ? "on" : ""}`} style={{ background: "var(--violet-strong)" }} />
          <span className="lp-t">{w4}</span>
        </span>
      </p>
      <div className="hero-cta">
        <p>{copy.lead}</p>
        <Link href={href} className={buttonClass({ variant: "dark", size: "lg" })}>
          {copy.cta}
          <Icon name="arrowRight" className="size-5" />
        </Link>
      </div>
      <div className="card hero-load" aria-hidden="true">
        <div className="flex items-baseline justify-between gap-3">
          <p className="t-label">{copy.load}</p>
          <p className="t-kicker">{copy.loadLevels[level]}</p>
        </div>
        <div className="meter">
          <div className="m-bar" style={{ transform: `scaleX(${load.toFixed(3)})` }} />
        </div>
        <ul className="worries">
          {copy.worries.map((w, i) => (
            <li key={w} className="t-ui worry">
              {w}
              <span className={`m-strike ${live(t, WORRY_AT[i]!) ? "on" : ""}`} />
            </li>
          ))}
        </ul>
      </div>
      <div className="hero-ph">
        <Phone t={t} photos={photos} />
      </div>
    </div>
  );
}

/** Téléphone d'une ligne « Menu / Courses / Session » : il boucle sur son seul écran. */
export function StepPhone({ from, span, rest, photos }: { from: number; span: number; rest: number; photos: PhonePhotos }) {
  const [ref, t] = useStoryClock(from, span, rest);
  return (
    <div ref={ref} className="step-phone">
      <Phone t={t} photos={photos} />
    </div>
  );
}
