"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/Button";
import { FormMessage, TextField } from "@/components/ui/Field";
import { fr } from "@/i18n/fr";
import { fitMenuFile } from "@/lib/menu-file";
import { importSchoolMenus, type MenuState, publishAllDrafts, saveSchoolMenu } from "@/server/actions/asso";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";

const t = fr.asso.menus;

export type MenuRow = {
  date: string;
  starter: string | null;
  main: string | null;
  side: string | null;
  dairy: string | null;
  dessert: string | null;
  note: string | null;
  status: "draft" | "published";
  edited: boolean;
  /** Menu saisi par une autre association de la même école : consultation seule. */
  readOnly: boolean;
  label: string;
};

const FIELDS = ["starter", "main", "side", "dairy", "dessert"] as const;

function DayForm({ schoolId, row, isNew = false }: { schoolId: string; row: MenuRow; isNew?: boolean }) {
  const [state, action, pending] = useActionState<MenuState, FormData>(saveSchoolMenu, {});
  if (row.readOnly) {
    return (
      <Card as="li" padding="sm">
        <p className="t-ui">{row.label}</p>
        <p>
          {FIELDS.map((f) => row[f])
            .filter(Boolean)
            .join(", ")}
        </p>
        <p className="t-small muted">{t.readOnly}</p>
      </Card>
    );
  }
  return (
    <Card as="li" padding="sm" data-testid={`menu-${row.date || "new"}`}>
      <form action={action} className="flex flex-col gap-3">
        <input type="hidden" name="schoolId" value={schoolId} />
        {isNew ? (
          <TextField id="new-date" name="date" type="date" label={t.date} required />
        ) : (
          <>
            <input type="hidden" name="date" value={row.date} />
            <p className="t-ui flex flex-wrap items-center gap-2">
              {row.label}
              <Pill tone={row.status === "published" ? "green" : "chip"}>
                {row.status === "published" ? t.published : t.draft}
              </Pill>
              {row.edited && <span className="t-small muted">{t.edited}</span>}
            </p>
          </>
        )}
        <div className="grid gap-3 min-[600px]:grid-cols-2">
          {FIELDS.map((f) => (
            <TextField
              key={f}
              id={`${row.date || "new"}-${f}`}
              name={f}
              label={t[f]}
              defaultValue={row[f] ?? ""}
              maxLength={200}
            />
          ))}
          <TextField
            id={`${row.date || "new"}-note`}
            name="note"
            label={t.note}
            defaultValue={row.note ?? ""}
            maxLength={300}
          />
        </div>
        {state.error && <FormMessage tone="error">{state.error}</FormMessage>}
        {state.ok && <FormMessage tone="success">{state.ok}</FormMessage>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" name="intent" value="save" variant="outline" disabled={pending}>
            {t.save}
          </Button>
          {row.status !== "published" && (
            <Button type="submit" name="intent" value="publish" disabled={pending}>
              {t.publish}
            </Button>
          )}
          {!isNew && row.status === "draft" && (
            <Button type="submit" name="intent" value="delete" variant="outline" disabled={pending}>
              {t.remove}
            </Button>
          )}
        </div>
      </form>
    </Card>
  );
}

export function MenusEditor({
  schoolId,
  rows,
  importsUsed,
  importsMax,
  active,
  menuUrl,
}: {
  schoolId: string;
  rows: MenuRow[];
  importsUsed: number;
  importsMax: number;
  active: boolean;
  /** Lien relu chaque semaine pour cette école, s'il y en a un. */
  menuUrl: string | null;
}) {
  const [importState, importAction, importing] = useActionState<MenuState, FormData>(async (prev, data) => {
    const file = data.get("file");
    if (file instanceof File && file.size > 0) {
      const ready = await fitMenuFile(file);
      if (!ready) return { error: t.importTooBig };
      data.set("file", ready);
    }
    return importSchoolMenus(prev, data);
  }, {});
  const [publishState, publishAction, publishing] = useActionState<MenuState, FormData>(publishAllDrafts, {});
  const [adding, setAdding] = useState(false);
  const drafts = rows.some((r) => r.status === "draft" && !r.readOnly);
  const blank: MenuRow = {
    date: "",
    starter: null,
    main: null,
    side: null,
    dairy: null,
    dessert: null,
    note: null,
    status: "draft",
    edited: false,
    readOnly: false,
    label: "",
  };
  if (!active) return <FormMessage tone="success">{t.inactive}</FormMessage>;
  return (
    <div className="flex flex-col gap-4">
      <form action={importAction} className="card flex flex-col gap-3">
        <input type="hidden" name="schoolId" value={schoolId} />
        <label htmlFor="menu-file" className="field-label">
          {t.importLabel}
        </label>
        <input
          id="menu-file"
          name="file"
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          className="input !pt-2.5"
        />
        <TextField
          id="menu-url"
          name="url"
          label={t.importUrl}
          type="url"
          inputMode="url"
          placeholder="https://"
          defaultValue={menuUrl ?? ""}
        />
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="follow" defaultChecked={!!menuUrl} className="mt-1 size-5" />
          <span>{t.importFollow}</span>
        </label>
        {menuUrl && <p className="t-small muted break-all">{t.importFollowing(menuUrl)}</p>}
        <p className="t-small muted">{t.importQuota(importsUsed, importsMax)}</p>
        {importState.error && <FormMessage tone="error">{importState.error}</FormMessage>}
        {importState.ok && <FormMessage tone="success">{importState.ok}</FormMessage>}
        <Button
          type="submit"
          variant="outline"
          className="self-start"
          disabled={importing || importsUsed >= importsMax}
        >
          {t.importCta}
        </Button>
      </form>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => setAdding(true)} disabled={adding}>
          {t.addDay}
        </Button>
        {drafts && (
          <form action={publishAction}>
            <input type="hidden" name="schoolId" value={schoolId} />
            <Button type="submit" disabled={publishing}>
              {t.publishAll}
            </Button>
          </form>
        )}
      </div>
      {publishState.error && <FormMessage tone="error">{publishState.error}</FormMessage>}
      {publishState.ok && <FormMessage tone="success">{publishState.ok}</FormMessage>}

      <ul className="flex flex-col gap-3">
        {adding && <DayForm schoolId={schoolId} row={blank} isNew />}
        {rows.map((r) => (
          <DayForm key={r.date} schoolId={schoolId} row={r} />
        ))}
      </ul>
      {!rows.length && !adding && <p className="muted">{t.empty}</p>}
    </div>
  );
}
