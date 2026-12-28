import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ItemForm } from "@/components/school/ItemForm";
import { LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/Layout";
import { fr } from "@/i18n/fr";
import { todayIn } from "@/lib/dates";
import { FEATURES } from "@/lib/features";
import { loadHouseholdContext } from "@/server/household-context";
import { requireHousehold } from "@/server/session";

export const metadata: Metadata = { title: fr.school.addShort };

/** Ajouter un mot de l'école (spec-papiers-ecole.md §2.6) : à la main pour l'instant. */
export default async function AddSchoolNotePage() {
  if (!FEATURES.schoolPapers) notFound();
  const { household } = await requireHousehold("/semaine/ecole/ajouter");
  if (household.role === "viewer") redirect("/semaine/ecole");
  const ctx = await loadHouseholdContext(household.id);
  const kids = ctx.members
    .filter((m) => m.kind === "child" && !m.archived)
    .map(({ id, name }) => ({ id, name }));
  return (
    <>
      <PageHeader title={fr.school.addTitle} description={fr.school.addIntro} />
      {kids.length ? (
        <ItemForm kids={kids} today={todayIn(ctx.timezone)} />
      ) : (
        <Card padding="cozy" className="flex flex-col gap-3">
          <p>{fr.school.noChild}</p>
          <LinkButton href="/settings/household" className="self-start">
            {fr.school.addChild}
          </LinkButton>
        </Card>
      )}
      <LinkButton href="/semaine/ecole" variant="outline" className="self-start">
        {fr.school.back}
      </LinkButton>
    </>
  );
}
