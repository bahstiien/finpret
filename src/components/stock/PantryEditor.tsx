"use client";

import { EmptyState } from "@/components/ui/Layout";
import { IngredientPicker } from "@/components/settings/IngredientPicker";
import { useMenuAction } from "@/components/menu/useMenuAction";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { fr } from "@/i18n/fr";
import { setPantry, setPantryUseBy } from "@/server/actions/stock";
import type { pantryRows } from "@/server/pantry-view";

const t = fr.stock;

const round = (unit: string, value: number) =>
  unit === "g" || unit === "ml" ? Math.round(value) : Math.round(value * 2) / 2;

/** Garde-manger : ce qu'on a déjà (quantité, « assez »), avec une date limite pour ce qu'il faut finir en priorité. */
export function PantryEditor({
  canEdit,
  pantry,
  ingredients,
}: {
  canEdit: boolean;
  pantry: ReturnType<typeof pantryRows>;
  ingredients: { key: string; label: string }[];
}) {
  const { run, pending } = useMenuAction();
  return (
    <div className="flex flex-col gap-3" data-testid="pantry">
      {pantry.length === 0 && (
        <EmptyState
          icon="pot"
          title={fr.gettingStarted.empty.pantry.title}
          action={
            canEdit ? (
              <Button type="button" onClick={() => document.getElementById("refused-search")?.focus()}>
                {fr.gettingStarted.empty.pantry.action}
              </Button>
            ) : undefined
          }
        >
          {fr.gettingStarted.empty.pantry.text}
        </EmptyState>
      )}
      <ul className="flex flex-col">
        {pantry.map((p) => (
          <li key={p.key} className="row flex-wrap" data-testid={`pantry-${p.key}`}>
            <div className="min-w-40 flex-1">
              <b className="mono">
                {p.label} : {p.display ?? t.enough}
              </b>
              {p.daysLeft !== null && (
                <p
                  className="tone-peach nb-flat mt-1 inline-block px-2 py-0.5 text-sm font-bold"
                  data-testid={`use-by-${p.key}`}
                >
                  {p.daysLeft < 0 ? t.useByPast : t.useBySoon(p.daysLeft)}
                </p>
              )}
              {canEdit ? (
                <label className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
                  {t.useByShort}
                  <input
                    type="date"
                    className="input w-auto"
                    aria-label={t.useBy(p.label)}
                    defaultValue={p.useBy ?? ""}
                    disabled={pending}
                    onChange={(e) => {
                      const value = e.target.value || null;
                      if (value !== p.useBy) run(() => setPantryUseBy(p.key, value));
                    }}
                  />
                </label>
              ) : null}
            </div>
            {canEdit && (
              <div className="flex items-center gap-2">
                {p.qty !== null && (
                  <>
                    <button
                      type="button"
                      aria-label={t.less(p.label)}
                      disabled={pending}
                      onClick={() => run(() => setPantry(p.key, round(p.unit, Math.max(0, p.qty! - p.step))))}
                      className="iconbtn text-xl font-bold"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      aria-label={t.more(p.label)}
                      disabled={pending}
                      onClick={() => run(() => setPantry(p.key, round(p.unit, p.qty! + p.step)))}
                      className="iconbtn text-xl font-bold"
                    >
                      +
                    </button>
                  </>
                )}
                <button
                  type="button"
                  aria-pressed={p.qty === null}
                  disabled={pending}
                  onClick={() => run(() => setPantry(p.key, p.qty === null ? p.step : null))}
                  className="chiptg"
                >
                  {t.enough}
                </button>
                <button
                  type="button"
                  aria-label={t.remove(p.label)}
                  disabled={pending}
                  onClick={() => run(() => setPantry(p.key, "remove"))}
                  className="iconbtn iconbtn--ghost"
                >
                  <Icon name="close" className="ic" />
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (
        <IngredientPicker
          label={t.addIngredient}
          options={ingredients}
          selected={[]}
          onChange={(keys) => {
            const key = keys[0];
            if (key) run(() => setPantry(key, null));
          }}
        />
      )}
    </div>
  );
}
