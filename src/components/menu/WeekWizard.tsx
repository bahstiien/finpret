"use client";

import { useState, useTransition } from "react";
import { PantryEditor } from "@/components/stock/PantryEditor";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ChipToggle } from "@/components/ui/Controls";
import { PageHeader } from "@/components/ui/Layout";
import { useToast } from "@/components/ui/Toast";
import { fr } from "@/i18n/fr";
import { startWeekAction } from "@/server/actions/menu";
import type { pantryRows } from "@/server/pantry-view";

const t = fr.weekWizard;

export type WizardSlotState = { on: boolean; a: number; c: number; fresh: boolean };
type Meal = "lunch" | "dinner";

/** Tunnel « nouvelle semaine » : 1. repas, convives et « le jour même » ; 2. garde-manger ; 3. revue du menu (/semaine). */
export function WeekWizard({
  start,
  replaces,
  initial,
  canGuests,
  canEdit,
  pantry,
}: {
  start: string;
  replaces: boolean;
  initial: Record<string, WizardSlotState>;
  canGuests: boolean;
  canEdit: boolean;
  /** null : garde-manger hors de l'offre, l'écran est sauté. */
  pantry: { rows: ReturnType<typeof pantryRows>; choices: { key: string; label: string }[] } | null;
}) {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [step, setStep] = useState<1 | 2>(1);
  const [slots, setSlots] = useState(initial);
  const total = 3;
  const chosen = Object.entries(slots).filter(([, s]) => s.on);
  const set = (k: string, patch: Partial<WizardSlotState>) =>
    setSlots((all) => ({ ...all, [k]: { ...all[k]!, ...patch } }));

  const generate = () =>
    startTransition(async () => {
      const res = await startWeekAction(start, {
        slots: Object.fromEntries(chosen.map(([k, s]) => [k, { a: s.a, c: s.c, fresh: s.fresh }])),
      });
      if (!res.ok) return toast(res.error, "error");
      // Navigation complète : un router.push pendant le rafraîchissement du tunnel restait bloqué derrière le
      // service worker (bouton grisé sans fin quand un menu existait déjà). Le bouton reste grisé jusqu'au changement de page.
      window.location.assign("/semaine?vue=organiser");
      await new Promise(() => undefined);
    });

  const stepper = (k: string, key: "a" | "c", label: string) => (
    <div className="stepper">
      <button
        type="button"
        aria-label={t.meals.minus(label)}
        disabled={slots[k]![key] <= 0}
        onClick={() => set(k, { [key]: slots[k]![key] - 1 })}
      >
        −
      </button>
      <output aria-live="polite" aria-label={label}>
        {slots[k]![key]}
      </output>
      <button
        type="button"
        aria-label={t.meals.plus(label)}
        disabled={slots[k]![key] >= 20}
        onClick={() => set(k, { [key]: slots[k]![key] + 1 })}
      >
        +
      </button>
    </div>
  );

  const cell = (d: number, m: Meal) => {
    const k = `${d}-${m}`;
    const s = slots[k]!;
    const label = `${fr.days[d - 1]} ${fr.meals[m].toLowerCase()}`;
    return (
      <div
        key={k}
        className={`nb-sm flex flex-col gap-2 p-3 ${s.on ? "tone-surface" : "tone-chip"}`}
        data-testid={`wiz-${k}`}
      >
        <button
          type="button"
          aria-pressed={s.on}
          aria-label={label}
          onClick={() => set(k, { on: !s.on })}
          className="chiptg self-start"
        >
          {fr.meals[m]} {s.on ? "✓" : ""}
        </button>
        {s.on && (
          <>
            {canGuests ? (
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="flex items-center gap-2">
                  {t.meals.adults} {stepper(k, "a", `${label} · ${t.meals.adults}`)}
                </span>
                <span className="flex items-center gap-2">
                  {t.meals.children} {stepper(k, "c", `${label} · ${t.meals.children}`)}
                </span>
              </div>
            ) : (
              <p className="mono text-sm text-muted">{t.meals.guests(s.a, s.c)}</p>
            )}
            <ChipToggle pressed={s.fresh} onToggle={() => set(k, { fresh: !s.fresh })}>
              {t.meals.sameDay}
            </ChipToggle>
          </>
        )}
      </div>
    );
  };

  if (step === 1) {
    return (
      <>
        <PageHeader eyebrow={t.step(1, total)} title={t.meals.title} description={t.meals.hint} />
        {replaces && (
          <p className="tone-peach nb-flat inline-block px-3 py-1 text-sm font-bold">{t.meals.replaces}</p>
        )}
        <div className="flex flex-col gap-4" data-testid="wizard-meals">
          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
            <section key={d} className="flex flex-col gap-2">
              <h2 className="t-3 capitalize">{fr.days[d - 1]}</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {cell(d, "lunch")}
                {cell(d, "dinner")}
              </div>
            </section>
          ))}
        </div>
        {chosen.length === 0 && <p className="text-sm font-bold">{t.meals.none}</p>}
        <div className="flex flex-col gap-2">
          {pantry ? (
            <Button type="button" size="lg" disabled={chosen.length === 0} onClick={() => setStep(2)}>
              {t.next}
            </Button>
          ) : (
            <>
              <Button type="button" size="lg" disabled={pending || chosen.length === 0} onClick={generate}>
                {t.go}
              </Button>
              <p className="t-small muted text-center">{t.stock.upsell}</p>
            </>
          )}
        </div>
      </>
    );
  }
  return (
    <>
      <PageHeader eyebrow={t.step(2, total)} title={t.stock.title} description={t.stock.hint} />
      <Card padding="cozy">
        <PantryEditor canEdit={canEdit} pantry={pantry!.rows} ingredients={pantry!.choices} />
      </Card>
      <div className="flex flex-col gap-2">
        <Button type="button" size="lg" disabled={pending} onClick={generate} data-testid="wizard-go">
          {t.go}
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={() => setStep(1)}>
          {t.back}
        </Button>
      </div>
    </>
  );
}
