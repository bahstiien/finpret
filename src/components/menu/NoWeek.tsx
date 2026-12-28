import { LinkButton } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { EmptyState, PageHeader } from "@/components/ui/Layout";
import { fr } from "@/i18n/fr";

/** Aucune semaine prévue : proposer d'en préparer une. */
export function NoWeek({
  header,
  canEdit,
  start,
  school = false,
}: {
  header: { date: string; greeting: string; name: string };
  canEdit: boolean;
  start: string;
  /** Mots de l'école ouverts : ils restent accessibles sans semaine prévue. */
  school?: boolean;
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
      {school && (
        <LinkButton href="/semaine/ecole" variant="ghost" size="sm" className="self-start">
          <Icon name="school" className="ic" />
          {fr.school.title}
        </LinkButton>
      )}
    </>
  );
}
