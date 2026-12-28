"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ChipToggle, Toggle } from "@/components/ui/Controls";
import { Checkbox } from "@/components/ui/Extras";
import { FormMessage, TextField } from "@/components/ui/Field";
import { expandRepeat, ITEM_KINDS, type ItemKind, weekdayOf } from "@/engine/school-notes";
import { fr } from "@/i18n/fr";
import { addDays, formatLong } from "@/lib/dates";
import { saveItemsAction } from "@/server/actions/school-notes";
import { type Child, useSchoolAction } from "./school";

const t = fr.school;

/** Écrire un mot à la main (spec-papiers-ecole.md §2.6). Rien n'est gardé tant qu'on n'a pas enregistré. */
export function ItemForm({ kids, today }: { kids: Child[]; today: string }) {
  const router = useRouter();
  const { run, pending, toast } = useSchoolAction();
  // Un seul enfant : déjà choisi. Plusieurs : aucun d'avance.
  const [who, setWho] = useState<string[]>(kids.length === 1 ? [kids[0]!.id] : []);
  const [kind, setKind] = useState<ItemKind>("bring");
  const [label, setLabel] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [weekly, setWeekly] = useState(false);
  const [until, setUntil] = useState("");
  const [unchecked, setUnchecked] = useState<string[]>([]);
  const [error, setError] = useState("");
  const max = addDays(today, 365);

  const repeated = weekly && date && until ? expandRepeat(weekdayOf(date), date, until, today) : [];
  const dates = weekly ? repeated.filter((d) => !unchecked.includes(d)) : [date];

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const problem = who.length === 0 ? t.whoMissing : dates.length === 0 ? t.datesMissing : "";
    setError(problem);
    if (problem) return;
    run(
      () =>
        saveItemsAction({
          paperId: crypto.randomUUID(),
          memberIds: who,
          items: [{ kind, label, time: kind === "date" && time ? time : null, dates }],
          unchecked: weekly ? repeated.length - dates.length : 0,
        }),
      (data) => {
        toast(data.message);
        router.push("/semaine/ecole");
      },
    );
  };

  return (
    <Card padding="cozy">
      <form onSubmit={submit} className="flex flex-col gap-5" data-testid="school-form">
        <fieldset className="flex flex-col gap-2">
          <legend className="field-label mb-2">{t.who}</legend>
          <div className="flex flex-wrap gap-2">
            {kids.map((k) => (
              <ChipToggle
                key={k.id}
                pressed={who.includes(k.id)}
                onToggle={() => setWho(who.includes(k.id) ? who.filter((id) => id !== k.id) : [...who, k.id])}
              >
                {k.name}
              </ChipToggle>
            ))}
          </div>
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="field-label mb-2">{t.what}</legend>
          <div className="flex flex-wrap gap-2">
            {ITEM_KINDS.map((k) => (
              <ChipToggle key={k} pressed={kind === k} onToggle={() => setKind(k)}>
                {t.kinds[k]}
              </ChipToggle>
            ))}
          </div>
        </fieldset>
        <TextField
          label={t.label}
          id="school-label"
          help={t.labelHelp}
          required
          maxLength={120}
          autoComplete="off"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <TextField
          label={t.date}
          id="school-date"
          type="date"
          required
          min={today}
          max={max}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        {kind === "date" && (
          <TextField
            label={t.time}
            id="school-time"
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
        )}
        <Toggle label={t.weekly} checked={weekly} onChange={setWeekly} />
        {weekly && (
          <TextField
            label={t.until}
            id="school-until"
            type="date"
            required
            min={date || today}
            max={max}
            value={until}
            onChange={(e) => setUntil(e.target.value)}
          />
        )}
        {repeated.length > 0 && (
          <fieldset className="flex flex-col" data-testid="school-dates">
            <legend className="field-label mb-2">{t.dates}</legend>
            {repeated.map((d) => (
              <Checkbox
                key={d}
                label={formatLong(d)}
                checked={!unchecked.includes(d)}
                onChange={(e) =>
                  setUnchecked(e.target.checked ? unchecked.filter((u) => u !== d) : [...unchecked, d])
                }
              />
            ))}
            <p className="field-help mt-2">{t.holidays}</p>
          </fieldset>
        )}
        {error && <FormMessage tone="error">{error}</FormMessage>}
        <Button type="submit" busy={pending}>
          {t.save}
        </Button>
      </form>
    </Card>
  );
}
