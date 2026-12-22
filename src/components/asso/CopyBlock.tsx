import { CopyButton } from "@/components/ui/CopyButton";
import { fr } from "@/i18n/fr";
import { Card } from "@/components/ui/Card";

/** Texte à copier-coller (e-mail type, message pour les groupes de parents). */
export function CopyBlock({ title, text }: { title: string; text: string }) {
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="t-2">{title}</h2>
      <pre className="tone-chip mono t-small rounded-r1 border-[length:var(--bw)] border-line p-3 whitespace-pre-wrap">{text}</pre>
      <CopyButton
        text={text}
        label={fr.asso.kit.copy}
        copiedLabel={fr.asso.kit.copied}
        variant="outline"
        className="self-start"
      />
    </Card>
  );
}
