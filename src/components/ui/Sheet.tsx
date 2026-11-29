"use client";

import { useEffect, useRef } from "react";
import { fr } from "@/i18n/fr";
import { Icon } from "./Icon";

/**
 * Feuille modale (§8.7) sur l'élément natif <dialog> : focus piégé, Échap pour fermer, fond cliquable.
 * En bas de l'écran sur mobile, centrée sur grand écran.
 */
export function Sheet({
  open,
  onClose,
  title,
  wide = false,
  busy = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Contenu riche (fiche recette) : la feuille s'élargit dès 1024 px. */
  wide?: boolean;
  /** Action en cours : la feuille ne se ferme pas (Échap, croix, fond), pour ne pas faire croire à une annulation. */
  busy?: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) onClose();
      }}
      className={`sheet m-0 mt-auto max-h-[90dvh] w-full max-w-none overflow-y-auto text-ink backdrop:bg-nav sm:m-auto sm:max-w-lg ${wide ? "lg:max-w-4xl" : ""}`}
    >
      {open && (
        <>
          <span className="sheet-handle" aria-hidden="true" />
          <div className="flex flex-col gap-4 pt-2 pb-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="t-2">{title}</h2>
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                aria-label={fr.common.close}
                className="iconbtn"
              >
                <Icon name="close" />
              </button>
            </div>
            {children}
          </div>
        </>
      )}
    </dialog>
  );
}
