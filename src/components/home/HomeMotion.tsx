"use client";

import { useEffect } from "react";

/**
 * Mouvement de l'accueil, sans rendu : les zones `[data-anime]` jouent leur animation une seule fois, à leur arrivée à
 * l'écran. Sans JavaScript ou avec « réduire les animations », home.css affiche directement l'état final.
 */
export function HomeMotion() {
  useEffect(() => {
    if (!matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    const zones = document.querySelectorAll("[data-anime]");
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          e.target.classList.add("joue");
          io.unobserve(e.target);
        }),
      { rootMargin: "0px 0px -30% 0px" },
    );
    zones.forEach((z) => {
      z.classList.add("anime");
      io.observe(z);
    });

    // Au clavier, un repas atteint avant la fin du défilement serait invisible : on va droit à la semaine rangée.
    const week = document.querySelector<HTMLElement>(".ac .sem");
    const showWeek = (e: FocusEvent) => {
      if (!CSS.supports("animation-timeline: view()") || !(e.target as Element).matches(":focus-visible")) return;
      const top = week!.closest<HTMLElement>(".haut")!.offsetHeight - innerHeight;
      window.scrollTo({ top, behavior: "instant" });
    };
    week?.addEventListener("focusin", showWeek);
    return () => {
      io.disconnect();
      week?.removeEventListener("focusin", showWeek);
    };
  }, []);
  return null;
}
