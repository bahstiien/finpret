"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { TextArea } from "@/components/ui/Field";
import { Callout } from "@/components/ui/Layout";
import { RecipeImage } from "@/components/ui/RecipeImage";
import { type CanteenLunch, dinnersFor, readCanteenWeek } from "@/engine/canteen-dinners";
import { cantineFr } from "@/i18n/cantine";
import { todayIn } from "@/lib/dates";
import type { CantineDinner } from "@/seo/cantine";
import { SectionHead } from "./Shell";

/** Outil « dîners selon la cantine » : tout se calcule dans le navigateur, rien n'est envoyé ni enregistré. */

const t = cantineFr.tool;
const FIELD = "menu-cantine";
// Menu sans date : la date ne sert pas, le rendu serveur et le navigateur donnent le même exemple.
const EXAMPLE = readCanteenWeek(t.example, "2027-01-04");

export function CantineTool({ dinners }: { dinners: readonly CantineDinner[] }) {
  /** `null` : rien de lisible n'a été collé, l'exemple est affiché. */
  const [week, setWeek] = useState<CanteenLunch[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  const picks = dinnersFor(week ?? EXAMPLE, dinners, round);

  // Pas de <form> : avant l'hydratation, un envoi natif mettrait le texte collé dans l'URL.
  const find = () => {
    const text = (document.getElementById(FIELD) as HTMLTextAreaElement).value;
    const read = readCanteenWeek(text, todayIn("Europe/Paris"));
    setWeek(read.length ? read : null);
    setFailed(!read.length);
    setRound(0);
  };

  return (
    <>
      <section aria-labelledby="outil" className="flex flex-col gap-3.5">
        <SectionHead id="outil" title={t.title} />
        <TextArea id={FIELD} label={t.label} help={t.help} placeholder={t.placeholder} rows={7} />
        {failed && <Callout tone="error">{t.unreadable}</Callout>}
        <Button type="button" size="lg" className="self-start" onClick={find}>
          {t.submit}
        </Button>
        <p className="t-small">{t.allergens}</p>
      </section>

      <section aria-labelledby="diners" className="flex flex-col gap-3.5">
        <SectionHead id="diners" title={week ? t.resultTitle : t.exampleTitle} tag={week ? undefined : t.exampleTag} />
        <p role="status" className="sr-only">
          {week || round
            ? picks.map((p) => `${t.days[p.day - 1]} : ${p.dinner?.name ?? t.noDinner}`).join(". ")
            : ""}
        </p>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {picks.map((p) => (
            <li key={p.day} className="card recipe-zoom flex flex-col gap-1.5">
              {p.dinner?.photo && (
                <RecipeImage
                  photo={p.dinner.photo}
                  sizes="(min-width: 1024px) 290px, (min-width: 640px) 50vw, 100vw"
                  decorative
                  className="card-photo mb-2"
                />
              )}
              <p className="t-kicker">{t.dinner(t.days[p.day - 1]!)}</p>
              {p.dinner ? (
                <h3 className="t-3">
                  <Link href={`/recettes/${p.dinner.slug}`} className="lnk inline-flex min-h-11 items-center">
                    {p.dinner.name}
                  </Link>
                </h3>
              ) : (
                <p className="font-bold">{t.noDinner}</p>
              )}
              <p className="t-small">{t.lunch(p.text)}</p>
              <p className="t-small font-bold">{p.groups.length ? t.groups(p.groups.join(", ")) : t.noGroups}</p>
            </li>
          ))}
        </ol>
        <Button type="button" variant="outline" className="self-start" onClick={() => setRound(round + 1)}>
          {t.more}
        </Button>
      </section>
    </>
  );
}
