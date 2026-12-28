"use client";

import { mergeChildren, type SchoolItem } from "@/engine/school-notes";
import { fr } from "@/i18n/fr";
import { type Child, SchoolCheck, useSchoolChecks } from "./school";

/** Bloc « École » d'une carte-jour, sous la cantine (spec-papiers-ecole.md §2.9). */
export function SchoolBlock({
  items,
  kids,
  today,
  canEdit,
}: {
  /** Lignes de ce jour. */
  items: SchoolItem[];
  kids: Child[];
  today: string;
  canEdit: boolean;
}) {
  const { shown, check } = useSchoolChecks(items);
  const rows = mergeChildren(
    shown,
    today,
    kids.map((k) => k.id),
  );
  return (
    <div className="nb-sm flex flex-col px-3 pt-3" data-testid="school-block">
      <h3 className="t-label">{fr.school.section}</h3>
      {rows.map((row) => (
        <SchoolCheck key={row.ids.join()} row={row} kids={kids} canEdit={canEdit} onCheck={check} />
      ))}
    </div>
  );
}
