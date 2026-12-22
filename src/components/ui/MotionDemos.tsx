"use client";

import { type PointerEvent, useEffect, useRef, useState } from "react";
import css from "./MotionDemos.module.css";

/** Démos isolées de la galerie : ces deux effets ne suivent pas les règles Néo (dégradé), aucun écran ne les utilise. */

/** Une lumière suit la souris et éclaire le bord des cartes voisines. */
export function SpotlightDemo() {
  const move = (e: PointerEvent<HTMLUListElement>) => {
    if (e.pointerType !== "mouse") return;
    for (const card of e.currentTarget.children as HTMLCollectionOf<HTMLElement>) {
      const r = card.getBoundingClientRect();
      card.style.setProperty("--x", `${e.clientX - r.left}px`);
      card.style.setProperty("--y", `${e.clientY - r.top}px`);
    }
  };
  return (
    <ul className={css.spotlight} onPointerMove={move}>
      {["Curry de pois chiches", "Lasagnes aux épinards", "Chili sin carne", "Soupe de potimarron"].map(
        (name) => (
          <li key={name} className="t-3">
            {name}
          </li>
        ),
      )}
    </ul>
  );
}

const POOL = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&/+*";
const randomChar = () => POOL[Math.floor(Math.random() * POOL.length)];

/** Les lettres du titre défilent puis se fixent de gauche à droite, une fois, quand il entre à l'écran. */
export function ScrambleTitle({ children: text }: { children: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const [fixed, setFixed] = useState(text.length);

  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer: ReturnType<typeof setInterval>;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      io.disconnect();
      const start = Date.now();
      timer = setInterval(() => {
        const n = Math.floor(((Date.now() - start) / 1000) * text.length);
        setFixed(Math.min(n, text.length));
        if (n >= text.length) clearInterval(timer);
      }, 45);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      clearInterval(timer);
    };
  }, [text]);

  // Chaque vraie lettre garde sa place (invisible) : ni la largeur ni les retours à la ligne ne bougent.
  let i = 0;
  return (
    <h3 ref={ref} className="t-1" aria-label={text}>
      {text.split(" ").map((word, w) => {
        const letters = [...word].map((c) => ({ c, at: i++ }));
        i++;
        return (
          <span key={w} aria-hidden="true">
            {w > 0 && " "}
            <span className="inline-block whitespace-nowrap">
              {letters.map(({ c, at }) => (
                <span key={at} className={css.letter} data-shown={at < fixed ? undefined : randomChar()}>
                  {c}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </h3>
  );
}
