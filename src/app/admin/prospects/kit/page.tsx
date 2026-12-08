import { readFile } from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import { CopyBlock } from "@/components/asso/CopyBlock";
import { PageHeader } from "@/components/ui/Layout";
import { requireAdmin } from "@/server/admin";

/** Kit de démarchage des associations (docs/associations/kit-demarchage.md) : une section à copier par bloc. */
export default async function AdminProspectKitPage() {
  await requireAdmin();
  const md = await readFile(path.join(process.cwd(), "docs/associations/kit-demarchage.md"), "utf8");
  // shortcut: rendu texte brut par section « ## » (pas de moteur markdown), à revoir si le kit s'enrichit d'images ou de liens.
  const [intro = "", ...sections] = md.split(/^## /m);
  return (
    <>
      <PageHeader
        title="Kit de démarchage"
        eyebrow={
          <Link href="/admin/prospects" className="underline">
            ← Pipeline associations
          </Link>
        }
        description={intro
          .replace(/^# .*\n/, "")
          .replace(/^-{3,}$/gm, "")
          .trim()}
      />
      {sections.map((s) => {
        const [title = "", ...body] = s.split("\n");
        // Les modèles d'e-mails sont en citation « > » : on l'enlève pour un copier-coller direct.
        const text = body
          .join("\n")
          .replace(/^> ?/gm, "")
          .replace(/^-{3,}$/gm, "")
          .trim();
        return <CopyBlock key={title} title={title} text={text} />;
      })}
    </>
  );
}
