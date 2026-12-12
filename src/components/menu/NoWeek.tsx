import { LinkButton } from "@/components/ui/Button";
import { EmptyState, PageHeader } from "@/components/ui/Layout";
import { fr } from "@/i18n/fr";

/** Aucune semaine prévue : proposer d'en préparer une. */
export function NoWeek({
  header,
  canEdit,
  start,
}: {
  header: { date: string; greeting: string; name: string };
  canEdit: boolean;
  start: string;
}) {
  return (
    <>
      <PageHeader
        eyebrow={header.date}
        title={
          <>
            {header.greeting}, {header.name}
          </>
        }
      />
      <EmptyState
        icon="sparkle"
        title={fr.gettingStarted.empty.menuNoWeek.title}
        action={
          canEdit ? (
            <LinkButton href={`/semaine/nouvelle?start=${start}`}>
              {fr.gettingStarted.empty.menuNoWeek.action}
            </LinkButton>
          ) : undefined
        }
      >
        {fr.gettingStarted.empty.menuNoWeek.text}
      </EmptyState>
    </>
  );
}
