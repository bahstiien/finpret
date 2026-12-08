"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Horloge d'une histoire animée : 10 pas par seconde, de `from` à `from + span` puis en boucle.
 * Elle ne tourne que lorsque l'élément est à l'écran et l'onglet visible. Avant le premier pas (rendu serveur,
 * sans JavaScript, mouvement réduit), elle reste sur `rest`, l'état final de l'histoire.
 */
export function useStoryClock<T extends HTMLElement = HTMLDivElement>(from: number, span: number, rest: number) {
  const ref = useRef<T>(null);
  const [t, setT] = useState(rest);
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let visible = false;
    let tick = 0;
    const io = new IntersectionObserver(([e]) => (visible = !!e?.isIntersecting), { threshold: 0.2 });
    io.observe(el);
    const id = setInterval(() => {
      if (!visible || document.hidden) return;
      tick = (tick + 1) % Math.round(span * 10);
      setT(from + tick / 10);
    }, 100);
    return () => {
      clearInterval(id);
      io.disconnect();
    };
  }, [from, span]);
  return [ref, t] as const;
}
