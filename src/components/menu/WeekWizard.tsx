"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { PantryEditor } from "@/components/stock/PantryEditor";
import { Button, LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { ChipToggle } from "@/components/ui/Controls";
import { PageHeader } from "@/components/ui/Layout";
import { useToast } from "@/components/ui/Toast";
import { fr } from "@/i18n/fr";
import { FLASH_KEY } from "@/lib/flash";
import { isNetworkError } from "@/lib/network-error";
import { startWeekAction } from "@/server/actions/menu";
import type { pantryRows } from "@/server/pantry-view";

const t = fr.weekWizard;

export type WizardSlotState = { on: boolean; a: number; c: number; fresh: boolean };
type Meal = "lunch" | "dinner";

/** Tunnel « nouvelle semaine » : 1. repas, convives et « le jour même » ; 2. garde-manger ; 3. revue du menu (/semaine). */
export function WeekWizard({
  start,
  replaces,
  initial,
  canGuests,
  canEdit,
  pantry,
}: {
  start: string;
  replaces: boolean;
  initial: Record<string, WizardSlotState>;
  canGuests: boolean;
  canEdit: boolean;
  /** null : garde-manger hors de l'offre, l'écran est sauté. */
  pantry: { rows: ReturnType<typeof pantryRows>; choices: { key: string; label: string }[] } | null;
}) {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [step, setStep] = useState<1 | 2>(1);
  const [slots, setSlots] = useState(initial);
  // Convives : repliés par défaut (la valeur du foyer convient à presque tous les repas).
  const [editing, setEditing] = useState<ReadonlySet<string>>(new Set());
  // `leaving` : l'action a réussi, le navigateur change de page ; `stuck` : il ne l'a pas fait à temps.
  const [leaving, setLeaving] = useState(false);
  const [stuck, setStuck] = useState(false);
  const [failed, setFailed] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const total = 3;
  const chosen = Object.entries(slots).filter(([, s]) => s.on);
  const set = (k: string, patch: Partial<WizardSlotState>) =>
    setSlots((all) => ({ ...all, [k]: { ...all[k]!, ...patch } }));

  // Changement d'étape : retour en haut et focus sur le titre, annoncé par les lecteurs d'écran.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) return void (first.current = false);
    const h1 = top.current?.querySelector("h1");
    h1?.setAttribute("tabindex", "-1");
    h1?.focus();
    window.scrollTo({ top: 0 });
  }, [step]);

  useEffect(() => {
    if (!leaving) return;
    const id = window.setTimeout(() => {
      setLeaving(false);
      setStuck(true);
    }, 10_000);
    return () => window.clearTimeout(id);
  }, [leaving]);

  const generate = () => {
    setFailed(false);
    startTransition(async () => {
      const res = await startWeekAction(start, {
        slots: Object.fromEntries(chosen.map(([k, s]) => [k, { a: s.a, c: s.c, fresh: s.fresh }])),
      }).catch((e: unknown) => {
        // Sans ça, une coupure réseau remplaçait le tunnel par la page d'erreur et effaçait la saisie.
        if (!isNetworkError(e)) throw e;
        return null;
      });
      if (!res) return setFailed(true);
      if (!res.ok) return toast(res.error, "error");
      // Message affiché par le menu à l'arrivée (budget dépassé, refus ignorés…).
      try {
        sessionStorage.setItem(FLASH_KEY, res.data.message);
      } catch {}
      // Navigation complète : un router.push pendant le rafraîchissement du tunnel restait bloqué derrière le
      // service worker. Sans changement de page au bout de 10 s, on le dit et on rend le bouton.
      setLeaving(true);
      window.location.assign("/semaine?vue=organiser");
    });
  };
  const busy = pending || leaving;
  // Menu déjà tiré mais page non ouverte : on propose de l'ouvrir plutôt que de le retirer au sort.
  const goButton = stuck ? (
    <LinkButton href="/semaine?vue=organiser" size="lg">
      {t.open}
    </LinkButton>
  ) : (
    <Button
      type="button"
      size="lg"
      busy={busy}
      disabled={chosen.length === 0}
      onClick={generate}
      data-testid="wizard-go"
    >
      {busy ? t.going : t.go}
    </Button>
  );
  const failure = (stuck || failed) && (
    <p role="alert" className="tone-peach nb-flat px-3 py-2 text-sm font-bold">
      {stuck ? t.stuck : t.failed}
    </p>
  );

  const stepper = (k: string, key: "a" | "c", label: string, focus = false) => (
    <div className="stepper max-sm:[&>output]:min-w-9">
      <button
        type="button"
        aria-label={t.meals.minus(label)}
        disabled={slots[k]![key] <= 0}
        onClick={() => set(k, { [key]: slots[k]![key] - 1 })}
      >
        −
      </button>
      <output aria-label={label}>{slots[k]![key]}</output>
      <button
        type="button"
        // Le bouton « convives » vient de laisser sa place aux compteurs
        autoFocus={focus}
        aria-label={t.meals.plus(label)}
        disabled={slots[k]![key] >= 20}
        onClick={() => set(k, { [key]: slots[k]![key] + 1 })}
      >
        +
      </button>
    </div>
  );

  const cell = (d: number, m: Meal) => {
    const k = `${d}-${m}`;
    const s = slots[k]!;
    const label = `${fr.days[d - 1]} ${fr.meals[m].toLowerCase()}`;
    const open = editing.has(k);
    return (
      <div
        key={k}
        className={`nb-sm flex min-w-0 flex-col gap-2 p-2 sm:p-3 ${s.on ? "tone-surface" : "tone-chip border-dashed"}`}
        data-testid={`wiz-${k}`}
      >
        <button
          type="button"
          aria-pressed={s.on}
          aria-label={label}
          onClick={() => set(k, { on: !s.on })}
          className="chiptg self-start"
        >
          {fr.meals[m]}
          {s.on && <Icon name="check" className="size-5" aria-hidden="true" />}
        </button>
        {s.on && (
          <>
            {canGuests && open ? (
              <div className="flex flex-wrap gap-3 text-sm">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {t.meals.adults} {stepper(k, "a", `${label} · ${t.meals.adults}`, true)}
                </span>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {t.meals.children} {stepper(k, "c", `${label} · ${t.meals.children}`)}
                </span>
              </div>
            ) : canGuests ? (
              <button
                type="button"
                className="lnk min-h-11 self-start text-left text-sm"
                aria-label={t.meals.editGuests(label, t.meals.guests(s.a, s.c))}
                onClick={() => setEditing(new Set(editing).add(k))}
              >
                {t.meals.guests(s.a, s.c)}
              </button>
            ) : (
              <p className="text-sm text-muted">{t.meals.guests(s.a, s.c)}</p>
            )}
            <ChipToggle
              pressed={s.fresh}
              label={t.meals.sameDayFor(label)}
              onToggle={() => set(k, { fresh: !s.fresh })}
            >
              {t.meals.sameDay}
            </ChipToggle>
          </>
        )}
      </div>
    );
  };

  return (
    <div ref={top} className="contents">
      {step === 1 ? (
        <>
          <PageHeader eyebrow={t.step(1, total)} title={t.meals.title} description={t.meals.hint} />
          <p className="t-small muted">{t.meals.sameDayHint}</p>
          {replaces && (
            <p className="tone-peach nb-flat inline-block px-3 py-1 text-sm font-bold">{t.meals.replaces}</p>
          )}
          <div className="flex flex-col gap-4 [&_button]:scroll-mb-24" data-testid="wizard-meals">
            {[1, 2, 3, 4, 5, 6, 7].map((d) => (
              <section key={d} className="flex flex-col gap-2">
                <h2 className="t-3 capitalize">{fr.days[d - 1]}</h2>
                <div className="grid gap-2 min-[360px]:grid-cols-2 sm:gap-3">
                  {cell(d, "lunch")}
                  {cell(d, "dinner")}
                </div>
              </section>
            ))}
          </div>
          {chosen.length === 0 && <p className="text-sm font-bold">{t.meals.none}</p>}
          {!pantry && <p className="t-small muted text-center">{t.stock.upsell}</p>}
          {/* Toujours à portée : au-dessus de la barre d'onglets sur mobile, en bas de fenêtre sinon. */}
          <div className="sticky bottom-24 z-10 flex flex-col gap-2 min-[900px]:bottom-4">
            {failure}
            {pantry ? (
              <Button type="button" size="lg" disabled={chosen.length === 0} onClick={() => setStep(2)}>
                {t.next}
              </Button>
            ) : (
              goButton
            )}
          </div>
        </>
      ) : (
        <>
          <PageHeader eyebrow={t.step(2, total)} title={t.stock.title} description={t.stock.hint} />
          <Card padding="cozy">
            <PantryEditor canEdit={canEdit} pantry={pantry!.rows} ingredients={pantry!.choices} />
          </Card>
          {failure}
          <div className="flex flex-col gap-2">
            {goButton}
            <Button type="button" variant="outline" disabled={busy} onClick={() => setStep(1)}>
              {t.back}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
