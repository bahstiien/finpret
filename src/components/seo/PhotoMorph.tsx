"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

const NAME = "recipe-photo";
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const onScreen = (el: HTMLElement | null | undefined) => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight ? el : null;
};
const hero = () => onScreen(document.querySelector<HTMLElement>(".recipe-hero"));
const tile = (path: string) =>
  onScreen(document.querySelector<HTMLElement>(`a[href="${CSS.escape(path)}"] .recipe-img`));

async function waitFor(find: () => HTMLElement | null, ms: number) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(16)) {
    const el = find();
    if (el) return el;
  }
  return null;
}

/**
 * La photo d'une carte recette grandit jusqu'à la fiche, et se replie dans la carte au retour (View Transitions).
 * Navigateur sans l'API ou mouvement réduit : navigation ordinaire.
 */
export function PhotoMorph() {
  const pathname = usePathname();
  const router = useRouter();
  const current = useRef(pathname);
  const arrived = useRef<(() => void) | null>(null);

  useEffect(() => {
    current.current = pathname;
    arrived.current?.();
  }, [pathname]);

  useEffect(() => {
    const scrolls = new Map<string, number>();
    let replaying = false;
    const enabled = () =>
      "startViewTransition" in document && !matchMedia("(prefers-reduced-motion: reduce)").matches;

    /** Même endroit de la liste qu'au départ, une fois qu'elle s'est remplie (recherche et page lues dans l'URL). */
    const restoreScroll = async () => {
      await sleep(50);
      window.scrollTo({ top: scrolls.get(location.href) ?? 0, behavior: "instant" });
    };

    const morph = (
      from: HTMLElement,
      direction: "in" | "out",
      go: () => void,
      find: () => HTMLElement | null,
    ) => {
      const root = document.documentElement;
      let to: HTMLElement | null = null;
      from.style.viewTransitionName = NAME;
      const vt = document.startViewTransition(async () => {
        const done = new Promise<void>((r) => (arrived.current = r));
        go();
        // L'écran est figé pendant l'attente : au-delà d'une seconde, la page arrive sans animation.
        await Promise.race([direction === "out" ? done.then(restoreScroll) : done, sleep(1000)]);
        from.style.viewTransitionName = "";
        to = await waitFor(find, 200);
        if (!to) return;
        to.style.viewTransitionName = NAME;
        root.dataset.morph = direction;
        const img = to.querySelector("img");
        if (img) await Promise.race([img.decode().catch(() => {}), sleep(300)]);
      });
      vt.ready.catch(() => {});
      void vt.finished
        .catch(() => {})
        .then(() => {
          if (to) to.style.viewTransitionName = "";
          // Le texte finit de se poser juste après la photo.
          setTimeout(() => delete root.dataset.morph, 400);
          root.style.scrollBehavior = "";
        });
    };

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const path = (e.target as Element).closest?.('a[href^="/recettes/"]')?.getAttribute("href");
      const from = path && enabled() ? tile(path) : null;
      if (!path || !from) return;
      e.preventDefault(); // <Link> ne navigue pas deux fois
      scrolls.set(location.href, window.scrollY);
      morph(from, "in", () => router.push(path), hero);
    };

    // Next écoute aussi popstate : on retient l'événement, puis on le rejoue une fois l'ancienne page photographiée.
    const onPopState = (e: PopStateEvent) => {
      if (replaying || !e.state || e.hasUAVisualTransition || !enabled()) return;
      const path = current.current;
      const from = hero();
      // Page quittée autrement que par une photo : le retour ordinaire du navigateur retrouve sa position.
      if (!from || location.pathname === path || !scrolls.has(location.href)) return;
      // Le défilement doux du site ferait glisser la liste après coup, à côté de sa place.
      document.documentElement.style.scrollBehavior = "auto";
      e.stopImmediatePropagation();
      const replay = () => {
        replaying = true;
        window.dispatchEvent(new PopStateEvent("popstate", { state: e.state }));
        replaying = false;
      };
      morph(from, "out", replay, () => tile(path));
    };

    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPopState, true);
    return () => {
      arrived.current?.();
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPopState, true);
    };
  }, [router]);

  return null;
}
