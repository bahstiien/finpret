"use client";

import { useOptimistic, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { useNudge } from "@/components/ui/useNudge";
import { andList, itemText, type ItemRow, type SchoolItem } from "@/engine/school-notes";
import { fr } from "@/i18n/fr";
import { formatLong } from "@/lib/dates";
import { isNetworkError } from "@/lib/network-error";
import { addToShoppingAction, setDoneAction } from "@/server/actions/school-notes";
import type { ActionResult } from "@/server/errors";

/** Ce que la page École et la carte du jour partagent : la case d'une ligne et les actions. */

export type Child = { id: string; name: string };

/** Lance une action des mots de l'école ; hors ligne : « Reconnecte-toi pour modifier. ». */
export function useSchoolAction() {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  // Une action qui réussit ne montre pas de message : sans ce réveil, l'écran rafraîchi peut ne jamais arriver.
  useNudge(pending);
  const run = <T,>(action: () => Promise<ActionResult<T>>, after?: (data: T) => void, before?: () => void) =>
    startTransition(async () => {
      before?.();
      const res = await action().catch((e: unknown): ActionResult<T> => {
        if (!isNetworkError(e)) throw e;
        return { ok: false, error: fr.school.offline };
      });
      if (res.ok) after?.(res.data);
      else toast(res.error, "error");
    });
  return { run, pending, toast };
}

/** Les lignes affichées, et la coche qui répond tout de suite (elle revient si l'action échoue). */
export function useSchoolChecks(items: SchoolItem[]) {
  const { run, pending, toast } = useSchoolAction();
  const [shown, apply] = useOptimistic(items, (state, change: { ids: string[]; done: boolean }) =>
    state.map((i) =>
      change.ids.includes(i.id) ? { ...i, doneAt: change.done ? new Date().toISOString() : null } : i,
    ),
  );
  const check = (ids: string[], done: boolean) =>
    run(
      () => setDoneAction({ ids, done }),
      undefined,
      () => apply({ ids, done }),
    );
  return { shown, check, run, pending, toast };
}

export const namesOf = (row: ItemRow, kids: Child[]) =>
  andList(row.memberIds.map((id) => kids.find((k) => k.id === id)?.name ?? ""));

/** « Léo, maillot, bonnet, serviette, mardi 12 janvier » : le nom complet d'une case. */
export const fullName = (row: ItemRow, kids: Child[]) =>
  `${namesOf(row, kids)}, ${itemText(row)}, ${formatLong(row.date)}`;

export function SchoolCheck({
  row,
  kids,
  canEdit,
  onCheck,
  children,
}: {
  row: ItemRow;
  kids: Child[];
  canEdit: boolean;
  onCheck: (ids: string[], done: boolean) => void;
  /** Précision sous la ligne (retard, répétition). */
  children?: React.ReactNode;
}) {
  return (
    <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-start gap-3 py-2.5">
      <input
        type="checkbox"
        className="cb"
        checked={row.done}
        disabled={!canEdit}
        aria-label={fullName(row, kids)}
        // Sentry note sinon l'intitulé (prénom et objet) des éléments touchés.
        data-sentry-element="school"
        onChange={(e) => onCheck(row.ids, e.target.checked)}
      />
      <span className="flex min-w-0 flex-col [overflow-wrap:anywhere]">
        <span className={`t-ui ${row.done ? "muted line-through" : ""}`}>
          {namesOf(row, kids)} · {itemText(row)}
        </span>
        {children}
      </span>
    </label>
  );
}

/** Les boutons de la semaine (§6) : ligne non cochée, à partir d'aujourd'hui, compte qui peut modifier. */
export const canAct = (row: ItemRow, today: string, canEdit: boolean) =>
  canEdit && !row.done && row.date >= today;

/** « Ajouter aux courses », puis « Dans tes courses » tant que l'article existe. */
export function AddToShopping({ row, kids }: { row: ItemRow; kids: Child[] }) {
  const { run, pending } = useSchoolAction();
  const label = row.inShopping ? fr.school.inShopping : fr.school.addShopping;
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="mb-2.5 self-start"
      disabled={row.inShopping || pending}
      aria-label={`${label} : ${fullName(row, kids)}`}
      data-sentry-element="school"
      onClick={() => run(() => addToShoppingAction({ ids: row.ids }))}
    >
      <Icon name={row.inShopping ? "check" : "basket"} className="ic" />
      {label}
    </Button>
  );
}
