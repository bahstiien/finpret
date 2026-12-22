import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { WeekWizard, type WizardSlotState } from "@/components/menu/WeekWizard";
import { fr } from "@/i18n/fr";
import { loadHouseholdContext } from "@/server/household-context";
import { householdCan } from "@/server/entitlements-load";
import { canPrepareNext } from "@/server/menu-view";
import { pantryChoices, pantryRows } from "@/server/pantry-view";
import { requireHousehold } from "@/server/session";
import { currentAndNext, engineEnvFor } from "@/server/weeks";

export const metadata: Metadata = { title: fr.nav.menu };

const SLOTS = [1, 2, 3, 4, 5, 6, 7].flatMap((d) => (["lunch", "dinner"] as const).map((m) => `${d}-${m}`));

/** Tunnel « nouvelle semaine » (écrans 1 et 2) ; l'écran 3 est la revue du menu sur /semaine. */
export default async function NewWeekPage({ searchParams }: { searchParams: Promise<{ start?: string }> }) {
  const { household } = await requireHousehold("/semaine/nouvelle");
  if (household.role === "viewer") redirect("/semaine");
  const ctx = await loadHouseholdContext(household.id);
  const { today, current, nextStart } = currentAndNext(ctx);
  const { start: asked } = await searchParams;
  const start = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : nextStart;
  const existing = ctx.weeks.find((w) => w.start_date === start) ?? null;
  if (existing?.frozen) redirect("/semaine");

  const active = ctx.members.filter((m) => !m.archived);
  const family = {
    a: active.filter((m) => m.kind === "adult").length,
    c: active.filter((m) => m.kind === "child").length,
  };
  const plan = existing?.plan;
  const sameDay = new Set(
    plan ? Object.keys(plan.weekend ?? {}).filter((k) => plan.removed.includes(k)) : [],
  );
  const slots: Record<string, WizardSlotState> = {};
  for (const k of SLOTS) {
    const weekend = Number(k[0]) > 5;
    const on = plan
      ? weekend && !ctx.settings.menu.weekendBatch
        ? !!plan.weekend?.[k]
        : !plan.removed.includes(k) || sameDay.has(k)
      : weekend && !ctx.settings.menu.weekendBatch
        ? false
        : !ctx.settings.menu.skip.includes(k);
    slots[k] = { on, ...(plan?.guests?.[k] ?? family), fresh: sameDay.has(k) };
  }

  const [canGuests, canPantry] = await Promise.all([
    householdCan(household.id, "menu.guests"),
    householdCan(household.id, "pantry"),
  ]);
  const env = canPantry ? await engineEnvFor(ctx) : null;
  // Du lundi au mercredi, la session de la semaine en cours peut encore se faire : on prévient avant de passer à la suite.
  const early = !!current && !current.frozen && !existing && start > current.start_date && !canPrepareNext(today);
  return (
    <>
      {early && (
        <p role="note" className="callout tone-warning text-sm font-bold" data-testid="early-next">
          {fr.weekWizard.early}
        </p>
      )}
      <WeekWizard
        start={start}
        replaces={!!existing}
        initial={slots}
        canGuests={canGuests}
        canEdit
        pantry={env ? { rows: pantryRows(ctx, env, today), choices: pantryChoices(ctx, env) } : null}
      />
    </>
  );
}
