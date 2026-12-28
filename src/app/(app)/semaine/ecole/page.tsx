import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReminderCard } from "@/components/school/ReminderCard";
import { SchoolList } from "@/components/school/SchoolList";
import { LinkButton } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Layout";
import { fr } from "@/i18n/fr";
import { todayIn } from "@/lib/dates";
import { FEATURES } from "@/lib/features";
import { notificationsSchema } from "@/lib/settings";
import { tipsSeen } from "@/server/getting-started";
import { loadHouseholdContext } from "@/server/household-context";
import { loadSchoolItems } from "@/server/school-notes";
import { requireHousehold, withSession } from "@/server/session";

export const metadata: Metadata = { title: fr.school.title };

/** Mots de l'école (spec-papiers-ecole.md §2.8) : adresse de la notification de la veille. */
export default async function SchoolPage() {
  if (!FEATURES.schoolPapers) notFound();
  const { user, household } = await requireHousehold("/semaine/ecole");
  const ctx = await loadHouseholdContext(household.id);
  const kids = ctx.members
    .filter((m) => m.kind === "child" && !m.archived)
    .map(({ id, name }) => ({ id, name }));
  const [items, row, seen] = await Promise.all([
    withSession((db) => loadSchoolItems(db, household.id)),
    withSession((db) =>
      db
        .selectFrom("user_settings")
        .select("notifications")
        .where("user_id", "=", user.id)
        .executeTakeFirst(),
    ),
    tipsSeen(user.id),
  ]);
  // « On te prévient la veille ? » : un mot est noté, et ce compte ne reçoit ni notification ni e-mail (§2.7).
  const settings = notificationsSchema.parse(row?.notifications ?? {});
  const reached = !!settings.consentAt && (settings.push || settings.email);
  const askReminder = items.length > 0 && !reached && !seen.includes("school_reminder");
  return (
    <>
      <PageHeader title={fr.school.title} />
      {askReminder && <ReminderCard settings={settings} />}
      <SchoolList
        items={items}
        kids={kids}
        today={todayIn(ctx.timezone)}
        canEdit={household.role !== "viewer"}
        weeks={ctx.weeks.map((w) => w.start_date)}
      />
      <LinkButton href="/semaine" variant="outline" className="self-start">
        {fr.settings.back}
      </LinkButton>
    </>
  );
}
