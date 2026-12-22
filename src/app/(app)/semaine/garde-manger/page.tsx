import type { Metadata } from "next";
import { PantryEditor } from "@/components/stock/PantryEditor";
import { LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/Layout";
import { fr } from "@/i18n/fr";
import { householdCan } from "@/server/entitlements-load";
import { loadHouseholdContext } from "@/server/household-context";
import { pantryChoices, pantryRows } from "@/server/pantry-view";
import { requireHousehold } from "@/server/session";
import { currentAndNext, engineEnvFor } from "@/server/weeks";

export const metadata: Metadata = { title: fr.stock.pantry };

/** Garde-manger, accessible tous les jours : la même liste que l'écran 2 du tunnel « nouvelle semaine ». */
export default async function PantryPage() {
  const { household } = await requireHousehold("/semaine/garde-manger");
  const canEdit = household.role !== "viewer";
  const allowed = await householdCan(household.id, "pantry");
  const ctx = await loadHouseholdContext(household.id);
  const env = allowed ? await engineEnvFor(ctx) : null;
  return (
    <>
      <PageHeader title={fr.stock.pantry} description={fr.weekWizard.stock.hint} />
      <Card padding="cozy" className="flex flex-col gap-4">
        {env ? (
          <PantryEditor
            canEdit={canEdit}
            pantry={pantryRows(ctx, env, currentAndNext(ctx).today)}
            ingredients={pantryChoices(ctx, env)}
          />
        ) : (
          <>
            <p>{fr.weekWizard.stock.upsell}</p>
            <LinkButton href="/settings/subscription" className="self-start">
              {fr.settings.sections.subscription}
            </LinkButton>
          </>
        )}
      </Card>
      <LinkButton href="/semaine" variant="outline" className="self-start">
        {fr.settings.back}
      </LinkButton>
    </>
  );
}
