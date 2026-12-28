"use client";

import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { clock, hintOf, mergeChildren, type SchoolItem } from "@/engine/school-notes";
import { fr } from "@/i18n/fr";
import { AddToShopping, canAct, type Child, SchoolCheck, useSchoolChecks } from "./school";

/**
 * Dîner d'un soir de réunion (§6) : déjà préparé (à réchauffer), ou à cuisiner le jour même et à passer en session.
 * Null dans les autres cas, semaine figée et lecture seule comprises : la ligne dit déjà « réunion à 18 h ».
 */
export type Evening = { reheat: string } | { cook: () => void } | null;

/** Bloc « École » d'une carte-jour, sous la cantine (spec-papiers-ecole.md §2.9). */
export function SchoolBlock({
  items,
  kids,
  today,
  canEdit,
  evening,
  onCake,
}: {
  /** Lignes de ce jour. */
  items: SchoolItem[];
  kids: Child[];
  today: string;
  canEdit: boolean;
  evening: Evening;
  /** Ouvre le choix du goûter ; null (semaine figée, goûter désactivé) : le gâteau va aux courses. */
  onCake: (() => void) | null;
}) {
  const { shown, check } = useSchoolChecks(items);
  const rows = mergeChildren(
    shown,
    today,
    kids.map((k) => k.id),
  );
  // Une seule fois par soir, même avec deux rendez-vous.
  const meeting = rows.find((r) => !r.done && r.date >= today && hintOf(r) === "evening");
  return (
    <div className="nb-sm flex flex-col px-3 pt-3" data-testid="school-block">
      <h3 className="t-label">{fr.school.section}</h3>
      {rows.map((row) => {
        const hint = hintOf(row);
        const act = canAct(row, today, canEdit);
        return (
          <div key={row.ids.join()} className="flex flex-col">
            <SchoolCheck row={row} kids={kids} canEdit={canEdit} onCheck={check} />
            {act && hint === "picnic" && <AddToShopping row={row} kids={kids} />}
            {act &&
              hint === "cake" &&
              (onCake ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mb-2.5 self-start"
                  onClick={onCake}
                >
                  <Icon name="cake" className="ic" />
                  {fr.school.chooseCake}
                </Button>
              ) : (
                <AddToShopping row={row} kids={kids} />
              ))}
            {row === meeting && evening && (
              <div className="flex flex-col gap-2 pb-2.5" data-testid="school-evening">
                <p className="t-small">
                  {"reheat" in evening
                    ? fr.school.reheat(evening.reheat)
                    : fr.school.meeting(clock(row.time!))}
                </p>
                {"cook" in evening && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="self-start"
                    onClick={evening.cook}
                  >
                    <Icon name="pot" className="ic" />
                    {fr.school.cookInSession}
                  </Button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
