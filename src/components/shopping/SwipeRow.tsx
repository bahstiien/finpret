"use client";

import { type PointerEvent, type ReactNode, useRef } from "react";

const THRESHOLD = 0.4; // lâchée au-delà : supprimée
const LIMIT = 0.6; // au-delà : la ligne résiste

/**
 * Ligne de liste qu'on glisse vers la gauche pour la supprimer (doigt ou souris). Le geste double un bouton accessible au
 * clavier, à garder dans `children`. `disabled` : ligne ordinaire. À poser dans un <li>, qui se referme après le départ de la ligne.
 */
export function SwipeRow({
  label,
  disabled = false,
  onDelete,
  children,
}: {
  label: string;
  disabled?: boolean;
  onDelete: () => void;
  children: ReactNode;
}) {
  const row = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; active: boolean } | null>(null);
  const dragged = useRef(false);

  const down = (e: PointerEvent) => {
    if (e.button !== 0 || (e.target as Element).closest("input")) return;
    drag.current = { x: e.clientX, y: e.clientY, dx: 0, active: false };
  };

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (!d.active) {
      const dy = Math.abs(e.clientY - d.y);
      if (Math.max(Math.abs(dx), dy) < 8) return;
      if (dx > 0 || dy > -dx) return void (drag.current = null);
      d.active = dragged.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    d.dx = Math.min(0, dx);
    const limit = e.currentTarget.offsetWidth * LIMIT;
    const pulled = -d.dx <= limit ? d.dx : -limit + (d.dx + limit) * 0.25;
    row.current!.style.transform = `translateX(${pulled}px)`;
  };

  const release = async (cancelled: boolean) => {
    const d = drag.current;
    const el = row.current;
    drag.current = null;
    setTimeout(() => (dragged.current = false));
    if (!d?.active || !el) return;
    const from = el.style.transform;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.style.transform = "";

    if (cancelled || -d.dx < el.offsetWidth * THRESHOLD) {
      if (!still)
        el.animate(
          [{ transform: from }, { transform: "translateX(6px)", offset: 0.7 }, { transform: "none" }],
          {
            duration: 270,
            easing: "steps(8, end)",
          },
        );
      return;
    }
    if (still) return onDelete();

    const li = el.closest("li")!;
    const out = el.animate([{ transform: from }, { transform: "translateX(-100%)" }], {
      duration: 180,
      easing: "steps(5, end)",
      fill: "forwards",
    });
    await out.finished;
    li.style.overflow = "hidden";
    const close = li.animate([{ height: `${li.offsetHeight}px` }, { height: "0px" }], {
      duration: 180,
      easing: "steps(6, end)",
      fill: "forwards",
    });
    await close.finished;
    onDelete();
    // Suppression refusée (hors ligne) : la ligne est encore là, elle reprend sa place.
    setTimeout(() => {
      out.cancel();
      close.cancel();
      li.style.overflow = "";
    }, 100);
  };

  if (disabled) return children;
  return (
    <div
      className="relative touch-pan-y overflow-hidden select-none"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={() => void release(false)}
      onPointerCancel={() => void release(true)}
      onClickCapture={(e) => {
        if (!dragged.current) return;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <span
        aria-hidden="true"
        className="t-ui absolute inset-0 flex items-center justify-end bg-[var(--danger)] px-4 text-[var(--on-danger)]"
      >
        {label}
      </span>
      <div ref={row} className="relative bg-surface">
        {children}
      </div>
    </div>
  );
}
