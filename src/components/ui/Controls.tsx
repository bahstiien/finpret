"use client";

import { type ReactNode, useId } from "react";

/** Interrupteur oui / non (zone tactile de 44 px). */
export function Toggle({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  // L'aide décrit l'interrupteur sans faire partie de son nom accessible.
  const hintId = useId();
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
      <span className="flex flex-col">
        <span className="font-bold">{label}</span>
        {hint && (
          <span id={hintId} aria-hidden="true" className="text-sm text-muted">
            {hint}
          </span>
        )}
      </span>
      <input
        type="checkbox"
        role="switch"
        aria-label={label}
        aria-describedby={hint ? hintId : undefined}
        className="peer sr-only"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span
        aria-hidden="true"
        className="toggle peer-checked:[background:var(--violet)] peer-checked:[&>.toggle-knob]:translate-x-6 peer-checked:[&>.toggle-knob]:bg-banana peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-(color:--focus)"
      >
        <span className="toggle-knob" />
      </span>
    </label>
  );
}

/** Compteur avec − et +. */
export function Stepper({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format = (v) => String(v),
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  format?: (value: number) => string;
}) {
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <span className="font-bold">{label}</span>
      <div className="stepper ml-auto">
        <button
          type="button"
          aria-label={`${label} : moins`}
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, Math.round((value - step) * 100) / 100))}
        >
          −
        </button>
        <output aria-live="polite" className="">
          {format(value)}
        </output>
        <button
          type="button"
          aria-label={`${label} : plus`}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, Math.round((value + step) * 100) / 100))}
        >
          +
        </button>
      </div>
    </div>
  );
}

/** Pastille à cocher (allergènes, filtres). */
export function ChipToggle({
  pressed,
  onToggle,
  label,
  children,
}: {
  pressed: boolean;
  onToggle: () => void;
  /** Nom complet quand le texte visible se répète à l'écran (il doit le contenir). */
  label?: string;
  children: ReactNode;
}) {
  return (
    <button type="button" aria-pressed={pressed} aria-label={label} onClick={onToggle} className="chiptg">
      {children}
    </button>
  );
}

/** Grille 7 × 2 (ou 5 × 2) de cases à cocher par créneau. */
export function SlotGrid({
  days,
  dayLabels,
  mealLabels,
  isOn,
  onToggle,
  label,
}: {
  days: number[];
  dayLabels: readonly string[];
  mealLabels: { lunch: string; dinner: string };
  isOn: (day: number, meal: "lunch" | "dinner") => boolean;
  onToggle: (day: number, meal: "lunch" | "dinner") => void;
  label: (day: number, meal: "lunch" | "dinner", on: boolean) => string;
}) {
  return (
    <table className="w-full border-separate border-spacing-1 sm:border-spacing-1.5">
      <thead>
        <tr>
          <th />
          {days.map((d) => (
            <th key={d} scope="col" className="text-xs font-bold text-muted">
              {dayLabels[d - 1]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {(["lunch", "dinner"] as const).map((meal) => (
          <tr key={meal}>
            <th scope="row" className="pr-1 text-left t-label">
              {mealLabels[meal]}
            </th>
            {days.map((d) => {
              const on = isOn(d, meal);
              return (
                <td key={d}>
                  <button
                    type="button"
                    aria-pressed={on}
                    aria-label={label(d, meal, on)}
                    onClick={() => onToggle(d, meal)}
                    className="chiptg w-full min-w-[36px] justify-center !px-0"
                  >
                    {on ? "✓" : "–"}
                  </button>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
