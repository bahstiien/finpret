"use client";

import { useState } from "react";
import { Button, IconButton, LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { groupItems, hintOf, type ItemRow, type SchoolItem, weekdayOf } from "@/engine/school-notes";
import { fr } from "@/i18n/fr";
import { formatDayShort, formatShort, mondayOf } from "@/lib/dates";
import { deleteItemsAction, saveItemsAction } from "@/server/actions/school-notes";
import { AddToShopping, canAct, type Child, fullName, SchoolCheck, useSchoolChecks } from "./school";

const t = fr.school;

/** La page École (spec-papiers-ecole.md §2.8) : à venir, puis fait ou passé. */
export function SchoolList({
  items,
  kids,
  today,
  canEdit,
  weeks,
}: {
  items: SchoolItem[];
  kids: Child[];
  today: string;
  canEdit: boolean;
  /** Lundis des semaines qui ont un menu : sans menu, pas de courses où ajouter. */
  weeks: string[];
}) {
  const { shown, check, run, toast } = useSchoolChecks(items);
  const [removing, setRemoving] = useState<ItemRow | null>(null);
  const { upcoming, past } = groupItems(
    shown,
    today,
    kids.map((k) => k.id),
  );

  /** « Annuler » : les mêmes lignes reviennent, groupées par saisie, enfant et chose. */
  const restore = (removed: SchoolItem[]) => {
    const groups = new Map<string, SchoolItem[]>();
    for (const i of removed) {
      const key = JSON.stringify([i.paperId, i.memberId, i.kind, i.label, i.time, !!i.doneAt]);
      groups.set(key, [...(groups.get(key) ?? []), i]);
    }
    for (const list of groups.values()) {
      const first = list[0]!;
      run(() =>
        saveItemsAction({
          paperId: first.paperId,
          memberIds: [first.memberId],
          items: [
            {
              kind: first.kind,
              label: first.label,
              time: first.time,
              dates: list.map((i) => i.date),
              done: !!first.doneAt,
            },
          ],
          restore: true,
        }),
      );
    }
  };
  const remove = (ids: string[]) => {
    const removed = items.filter((i) => ids.includes(i.id));
    setRemoving(null);
    run(
      () => deleteItemsAction({ ids }),
      () => toast(t.removed, "info", { label: fr.common.undo, onClick: () => restore(removed) }),
    );
  };

  const list = (rows: ItemRow[], testid: string) => (
    <div className="flex flex-col gap-4" data-testid={testid}>
      {[...new Set(rows.map((r) => r.date))].map((date) => (
        <div key={date} className="flex flex-col">
          <h3 className="t-label mono first-letter:uppercase">{formatDayShort(date)}</h3>
          <ul className="flex flex-col">
            {rows
              .filter((r) => r.date === date)
              .map((row) => (
                <li key={row.ids.join()} className="row !py-0">
                  <div className="flex min-w-0 flex-1 flex-col">
                    <SchoolCheck row={row} kids={kids} canEdit={canEdit} onCheck={check}>
                      {row.late && <span className="t-small muted">{t.late(formatDayShort(row.date))}</span>}
                      {row.repeat && (
                        <span className="t-small muted">
                          {t.repeat(weekdayOf(row.date), formatShort(row.repeat.until))}
                        </span>
                      )}
                    </SchoolCheck>
                    {canAct(row, today, canEdit) &&
                      (row.kind === "bring" || hintOf(row) === "picnic") &&
                      weeks.includes(mondayOf(row.date)) && <AddToShopping row={row} kids={kids} />}
                  </div>
                  {canEdit && (
                    <IconButton
                      type="button"
                      icon="close"
                      className="shrink-0"
                      label={t.remove(fullName(row, kids))}
                      data-sentry-element="school"
                      onClick={() => (row.repeat ? setRemoving(row) : remove(row.ids))}
                    />
                  )}
                </li>
              ))}
          </ul>
        </div>
      ))}
    </div>
  );

  return (
    <>
      {canEdit && kids.length > 0 && (
        <LinkButton href="/semaine/ecole/ajouter" className="self-start">
          <Icon name="plus" className="ic" />
          {t.addShort}
        </LinkButton>
      )}
      <Card padding="cozy" className="flex flex-col gap-4">
        {upcoming.length === 0 && past.length === 0 ? (
          <p>{t.empty}</p>
        ) : (
          <>
            {upcoming.length > 0 && (
              <>
                <h2 className="t-2">{t.upcoming}</h2>
                {list(upcoming, "school-upcoming")}
              </>
            )}
            {past.length > 0 && (
              <details>
                <summary className="min-h-11 cursor-pointer content-center t-ui">{t.past}</summary>
                <div className="pt-3">{list(past, "school-past")}</div>
              </details>
            )}
          </>
        )}
        <p className="t-small muted">{t.footer}</p>
      </Card>
      <Sheet open={!!removing} onClose={() => setRemoving(null)} title={t.removeTitle}>
        {removing?.repeat && (
          <>
            <p className="t-ui">{fullName(removing, kids)}</p>
            <Button type="button" variant="outline" onClick={() => remove(removing.ids)}>
              {t.removeOne}
            </Button>
            <Button type="button" variant="danger" onClick={() => remove(removing.repeat!.ids)}>
              {t.removeAll}
            </Button>
          </>
        )}
      </Sheet>
    </>
  );
}
