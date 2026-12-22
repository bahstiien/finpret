"use client";

import { useMemo, useRef, useState } from "react";
import { fr } from "@/i18n/fr";
import { type IngredientOption, searchIngredients } from "@/lib/ingredient-search";

export type { IngredientOption };

/** Recherche dans les ingrédients du catalogue (ingrédients refusés). */
export function IngredientPicker({
  options,
  selected,
  onChange,
  label,
}: {
  options: IngredientOption[];
  selected: string[];
  onChange: (keys: string[]) => void;
  label: string;
}) {
  const t = fr.onboarding.steps.diet;
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const byKey = useMemo(() => new Map(options.map((o) => [o.key, o.label])), [options]);
  const matches = useMemo(
    () =>
      searchIngredients(
        options.filter((o) => !selected.includes(o.key)),
        query,
      ),
    [options, query, selected],
  );

  return (
    <div className="flex flex-col gap-3">
      <label htmlFor="refused-search" className="field-label">
        {label}
      </label>
      <input
        ref={search}
        id="refused-search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t.refusedSearch}
        autoComplete="off"
        className="input"
      />
      {query.trim() && (
        <ul className="flex flex-wrap gap-2" aria-label={t.refusedSearch}>
          {matches.length ? (
            matches.map((o) => (
              <li key={o.key}>
                <button
                  type="button"
                  className="chiptg"
                  onClick={() => {
                    onChange([...selected, o.key]);
                    setQuery("");
                    // La suggestion disparaît : le focus revient au champ, prêt pour l'ingrédient suivant.
                    search.current?.focus();
                  }}
                >
                  + {o.label}
                </button>
              </li>
            ))
          ) : (
            <li className="text-sm text-muted">{t.noMatch}</li>
          )}
        </ul>
      )}
      {selected.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {selected.map((k) => (
            <li key={k}>
              <button
                type="button"
                aria-label={t.removeRefused(byKey.get(k) ?? k)}
                className="chiptg !bg-peach !text-ink"
                onClick={() => onChange(selected.filter((x) => x !== k))}
              >
                {byKey.get(k) ?? k} ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
