import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SettingsRow } from "@/components/settings/SettingsRow";
import { Card } from "@/components/ui/Card";
import { fr } from "@/i18n/fr";
import { groupsFor } from "@/lib/settings-sections";
import { requireHousehold } from "@/server/session";

export const metadata: Metadata = { title: fr.settings.title };

const t = fr.settings;

/** Accueil des réglages : toutes les sections, rangées par groupe. Un membre n'a que son Profil. */
export default async function SettingsIndex() {
  const { household } = await requireHousehold("/settings");
  if (household.role !== "admin") redirect("/settings/profile");
  return groupsFor(household.role).map((g) => (
    <section key={g.key} className="flex flex-col gap-2" aria-labelledby={`group-${g.key}`}>
      <h2 id={`group-${g.key}`} className="t-kicker muted">
        {t.groups[g.key]}
      </h2>
      <Card as="ul" padding="none" className="overflow-hidden">
        {g.sections.map((s) => (
          <SettingsRow key={s} href={`/settings/${s}`} label={t.sections[s]} hint={t.hints[s]} />
        ))}
        {g.key === "account" && (
          <SettingsRow href="/progres?from=profile" label={fr.progress.nav} hint={t.progressHint} icon="passport" />
        )}
      </Card>
    </section>
  ));
}
