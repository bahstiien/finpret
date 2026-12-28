import { useEffect, useState } from "react";

/**
 * Next 15.5 : après une action serveur, l'écran rafraîchi reste parfois en attente jusqu'au prochain rendu. Tout
 * changement d'état le débloque : on en provoque un toutes les 500 ms tant que `active` est vrai.
 * shortcut: à poser là où une action attend un rafraîchissement, à retirer si une version de Next corrige l'attente.
 */
export function useNudge(active: boolean) {
  const [, setNudged] = useState(0);
  useEffect(() => {
    if (!active) return;
    const nudge = setInterval(() => setNudged((n) => n + 1), 500);
    return () => clearInterval(nudge);
  }, [active]);
}
