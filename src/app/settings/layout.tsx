import { SettingsShell } from "@/components/settings/SettingsNav";
import { SettingsRow } from "@/components/settings/SettingsRow";
import { AppFrame } from "@/components/ui/AppFrame";
import { Card } from "@/components/ui/Card";
import { fr } from "@/i18n/fr";
import { groupsFor } from "@/lib/settings-sections";
import { loadHouseholdContext } from "@/server/household-context";
import { requireHousehold, withSession } from "@/server/session";
import { currentAndNext } from "@/server/weeks";
import { PageHeader } from "@/components/ui/Layout";

const help = fr.settings.help;

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const { user, household } = await requireHousehold("/settings");
  const ctx = await loadHouseholdContext(household.id);
  const { current, next } = currentAndNext(ctx);
  const week = next ?? current;
  let left = 0;
  if (week) {
    const { n } = await withSession((db) =>
      db
        .selectFrom("shopping_items")
        .select((eb) => eb.fn.countAll<number>().as("n"))
        .where("week_id", "=", week.id)
        .where("checked", "=", false)
        .executeTakeFirstOrThrow(),
    );
    left = Number(n);
  }
  return (
    <AppFrame shoppingLeft={left} userName={ctx.members.find((m) => m.userId === user.id)?.name || user.email}>
      <PageHeader title={fr.settings.title} />
      <SettingsShell groups={groupsFor(household.role)}>{children}</SettingsShell>
      {/* Sous toutes les sections : un membre n'a pas l'accueil des réglages. */}
      <section className="flex max-w-3xl flex-col gap-2" aria-labelledby="settings-help">
        <h2 id="settings-help" className="t-kicker muted">
          {help.title}
        </h2>
        <Card as="ul" padding="none" className="overflow-hidden">
          <SettingsRow href="/faq" label={help.faq} hint={help.faqHint} />
          <SettingsRow href="/contact" label={help.contact} hint={help.contactHint} />
        </Card>
      </section>
    </AppFrame>
  );
}
