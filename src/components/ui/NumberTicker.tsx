import type { CSSProperties } from "react";

/**
 * Nombre déjà formaté dont les chiffres roulent quand il change. Les colonnes sont comptées depuis la droite (les unités
 * restent les unités) et dessinées en CSS : le texte lu et copié reste `value`.
 */
export function NumberTicker({ value }: { value: string }) {
  return (
    <span className="tick mono">
      <span className="sr-only">{value}</span>
      {[...value].map((c, i, all) =>
        /\d/.test(c) ? (
          <i key={all.length - i} aria-hidden="true" data-digit="" style={{ "--d": c } as CSSProperties} />
        ) : (
          <i key={all.length - i} aria-hidden="true" data-char={c} />
        ),
      )}
    </span>
  );
}
