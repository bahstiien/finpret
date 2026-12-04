"use client";

import { useSyncExternalStore } from "react";
import { fr } from "@/i18n/fr";

const subscribe = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

/** Bandeau affiché tant que l'appareil est hors ligne (la PWA garde les écrans en cache). */
export function OfflineBanner() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  if (online) return null;
  return (
    <p role="status" className="offline toast text-sm font-bold print:hidden">
      {fr.common.offline}
    </p>
  );
}
