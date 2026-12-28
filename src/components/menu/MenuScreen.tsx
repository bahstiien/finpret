"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useToast } from "@/components/ui/Toast";
import { Button, LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { SectionHeader } from "@/components/ui/Layout";
import { RecipeImage } from "@/components/ui/RecipeImage";
import { Sheet } from "@/components/ui/Sheet";
import type { CanteenCourses } from "@/engine/canteen";
import { dur } from "@/engine/format";
import { fr } from "@/i18n/fr";
import type { SchoolItem } from "@/engine/school-notes";
import { formatShort } from "@/lib/dates";
import { FLASH_KEY } from "@/lib/flash";
import {
  feedbackAction,
  keepDishAction,
  moveAction,
  removeDishAction,
  restoreDishAction,
  setFreshAction,
  suggestWeekendAction,
  swapDish,
  toggleDoubleAction,
  toggleGridSlot,
  validateMenuAction,
} from "@/server/actions/menu";
import { schoolToWeekAction } from "@/server/actions/school-notes";
import type { DishCard, MenuView } from "@/server/menu-view";
import type { Child } from "@/components/school/school";
import { type Evening, SchoolBlock } from "@/components/school/SchoolBlock";
import { WeekBoard } from "./WeekBoard";
import { Flag } from "./Flag";
import { AlternativesSheet, GuestsSheet, MoveSheet, RecipePickerSheet, RecipeSheet } from "./Sheets";
import { useMenuAction } from "./useMenuAction";

const t = fr.menuScreen;
type SwapKind = Exclude<DishCard["kind"], "weekend">;

export type CanteenEntry = {
  name: string;
  text: string;
  /** Entrée, plat et dessert lus dans `text` (moteur, `canteenCourses`). */
  courses?: CanteenCourses;
  duplicates: string[];
  note?: string | null;
  edited?: boolean;
};

const COURSES = [
  ["starter", "carrot"],
  ["main", "menu"],
  ["dessert", "cake"],
] as const;

/** Menu de la cantine dans la carte-jour ; `current` : jour sélectionné (repère des tests de bout en bout). */
function CanteenBlock({ entry, current }: { entry: CanteenEntry; current: boolean }) {
  const courses = entry.courses;
  return (
    <div className="nb-sm flex flex-col gap-2 p-3" data-testid={current ? "canteen-today" : "canteen-day"}>
      <h3 className="t-label">{fr.canteen.today(entry.name)}</h3>
      {courses ? (
        <dl className="flex flex-col gap-2" data-testid="canteen-courses">
          {COURSES.filter(([k]) => courses[k].length).map(([k, icon]) => (
            <div key={k} className="flex flex-col gap-0.5">
              <dt className="flex items-center gap-1.5 t-kicker">
                <Icon name={icon} className="size-5" />
                {fr.canteen.courses[k]}
              </dt>
              <dd className="m-0 flex flex-col pl-6.5 t-ui">
                {courses[k].map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="t-ui">{entry.text}</p>
      )}
      {entry.note && <p className="t-small muted">{entry.note}</p>}
      {entry.edited && (
        <p className="t-small muted" data-testid="canteen-edited">
          {fr.canteen.edited}
        </p>
      )}
      <p className="t-small muted" data-testid="canteen-allergens">
        {fr.canteen.allergens}
      </p>
      {entry.duplicates.length > 0 && (
        <p
          className="nb-sm tone-peach t-small px-3 py-2 font-bold"
          role="note"
          data-testid="canteen-duplicate"
        >
          {fr.canteen.duplicate(entry.duplicates.join(", "))}
        </p>
      )}
    </div>
  );
}

type Sheet =
  | {
      kind: "guests";
      day: number;
      meal: "lunch" | "dinner";
      counts: { a: number; c: number };
      custom: boolean;
      /** Ouverte depuis la grille : propose aussi « Déplacer » et « Ne rien prévoir ». */
      fromGrid?: boolean;
    }
  | { kind: "move"; from: string }
  | { kind: "weekend"; key: string; batch?: "add" | "restore" }
  /** `fromSchool` : ouverte depuis un mot « gâteau » (aide et mesure). */
  | { kind: "cake"; fromSchool?: boolean }
  | { kind: "add" }
  | { kind: "replace"; dish: DishCard & { kind: "main" | "soup" | "simple" } }
  | { kind: "recipe"; recipeId: string }
  | { kind: "alt"; dish: DishCard & { kind: "main" | "soup" | "simple" }; avoid?: string[] }
  | null;

const letterOf = (i: number) => String.fromCharCode(65 + i);
const isSwappable = (d: DishCard): d is DishCard & { kind: "main" | "soup" | "simple" } =>
  d.kind === "main" || d.kind === "soup" || d.kind === "simple";

/** « Au jour le jour » : lecture du jour (carrousel) ; « Organiser » : grille des repas et plats à changer. */
export type MenuMode = "eat" | "prep";

export function MenuScreen({
  header,
  view,
  canEdit,
  frozen = false,
  sessionMinutes,
  sessionDay,
  shortcuts,
  childFactor,
  weeks,
  canteen = {},
  school = null,
  initialMode,
  guide,
  topSlot,
  hideBanner = false,
  dayTip,
  swapsLeft = null,
}: {
  /** Changements gratuits restants cette semaine ; null : illimités. */
  swapsLeft?: number | null;
  header: { date: string; greeting: string; name: string };
  view: MenuView;
  canEdit: boolean;
  /** Session lancée : la semaine est figée, ses boutons de modification disparaissent. */
  frozen?: boolean;
  sessionMinutes: number;
  /** Jour de session du foyer (« dimanche », « samedi »…), réglable. */
  sessionDay: string;
  shortcuts: { family: { a: number; c: number }; adults: { a: number; c: number } };
  childFactor: number;
  weeks: {
    isCurrent: boolean;
    hasNext: boolean;
    hasCurrent: boolean;
    nextStart: string;
    canPrepareNext: boolean;
  };
  /** Cantine des enfants par date (§13), avec les bases en commun avec le dîner. */
  canteen?: Record<string, CanteenEntry[]>;
  /** Mots de l'école de la semaine ; null : fonction coupée ou foyer sans enfant. */
  school?: { items: SchoolItem[]; kids: Child[]; today: string; cakeOn: boolean } | null;
  initialMode: MenuMode;
  /** Liste « Ta première semaine » : la seule progression affichée ; après le repas du jour une fois la semaine commencée. */
  guide?: React.ReactNode;
  /** Carte d'aide de la prise en main ; `hideBanner` : elle prend la place du bandeau (une seule carte d'action). */
  topSlot?: React.ReactNode;
  hideBanner?: boolean;
  dayTip?: React.ReactNode;
}) {
  const inWeek = view.todayIndex >= 1 && view.todayIndex <= 7;
  const [selected, setSelected] = useState(inWeek ? view.todayIndex : 1);
  const [sheet, setSheet] = useState<Sheet>(null);
  const { run, pending } = useMenuAction();
  const router = useRouter();
  const toast = useToast();
  // Message laissé par le tunnel « nouvelle semaine » (budget dépassé, refus ignorés…) avant sa navigation complète.
  useEffect(() => {
    try {
      const flash = sessionStorage.getItem(FLASH_KEY);
      if (!flash) return;
      sessionStorage.removeItem(FLASH_KEY);
      toast(flash);
    } catch {}
  }, [toast]);
  const [validating, startValidate] = useTransition();
  // Semaine figée (session lancée) : plus de bouton de modification, seulement la lecture et les retours.
  const editable = canEdit && !frozen;
  const [chosen, setMode] = useState<MenuMode>(initialMode);
  const mode: MenuMode = editable ? chosen : "eat";
  const today = inWeek ? view.days[view.todayIndex - 1] : null;
  // Alerte doublon cantine / dîner (§13) : un bandeau par jour concerné, « Changer » sur le plat du soir.
  const canteenKids = [...new Set(Object.values(canteen).flatMap((list) => list.map((c) => c.name)))].sort();
  const alerts = view.days.flatMap((d) => {
    const groups = [...new Set((canteen[d.iso] ?? []).flatMap((c) => c.duplicates))];
    if (!groups.length) return [];
    const dinner = d.meals.find((m) => m.meal === "dinner" && !m.removed);
    return [{ day: d.day, groups, dinner: dinner && dinner.kind !== "weekend" ? dinner : null }];
  });
  const tonightName = today?.meals.find((m) => m.meal === "dinner" && !m.removed)?.name;
  // Retours : seulement pour un plat déjà servi (jusqu'à aujourd'hui inclus).
  const eaten = (recipeId: string) =>
    view.days.some(
      (d) => d.day <= view.todayIndex && d.meals.some((m) => m.recipeId === recipeId && !m.removed),
    );
  const recipeOf = (id: string) => view.recipes.find((r) => r.recipeId === id) ?? null;
  const open = (recipeId: string) => {
    if (recipeOf(recipeId)) setSheet({ kind: "recipe", recipeId });
  };
  // Soir de réunion (mots de l'école, §6) : le menu ne change que si le parent touche le bouton.
  const eveningOf = (d: MenuView["days"][number]): Evening => {
    const dinner = d.meals.find((m) => m.meal === "dinner" && !m.removed);
    // Un soir simple se cuisine le soir et n'entre pas dans la session.
    if (!dinner || dinner.kind === "simple") return null;
    if (dinner.kind !== "weekend") return { reheat: dinner.name.toLowerCase() };
    const fresh = view.dishes.find((x) => x.kind === "weekend" && x.fresh?.keys[0] === dinner.key)?.fresh;
    if (!editable || !fresh?.canToggle) return null;
    return {
      cook: () =>
        run(
          () => setFreshAction(view.weekId, fresh.keys, false),
          () => void schoolToWeekAction({ hint: "evening" }).catch(() => {}),
        ),
    };
  };
  const dishActions = (d: DishCard, after?: () => void, hideSwap = false) => (
    <DishActions
      dish={d}
      pending={pending}
      hideSwap={hideSwap}
      onDouble={() => run(() => toggleDoubleAction(view.weekId, d.index))}
      onFresh={() => d.fresh && run(() => setFreshAction(view.weekId, d.fresh!.keys, !d.fresh!.on), after)}
      onSwap={() =>
        d.kind === "weekend"
          ? setSheet({ kind: "weekend", key: d.fresh!.keys[0]! })
          : isSwappable(d)
            ? setSheet({ kind: "alt", dish: d })
            : run(() => swapDish(view.weekId, d.kind as SwapKind, d.index), after)
      }
    />
  );
  // Revue du menu proposé : semaine pas encore commencée, ni validée ni figée.
  const reviewing = mode === "prep" && !view.validated && view.todayIndex < 1;
  const reviewable = view.dishes.filter(isSwappable);
  const keptCount = reviewable.filter((d) => d.kept).length;
  const dishList = (
    <section id="plats" className="flex scroll-mt-4 flex-col gap-4">
      <SectionHeader
        title={t.dishes}
        aside={<span className="mono">{t.dishCount(view.dishes.length)}</span>}
      />
      <ul className="flex flex-col gap-3" data-testid="dishes">
        {view.dishes.map((d, i) => (
          <DishRow
            // Les plats du jour même ont tous l'index 0 : leur créneau les distingue.
            key={`${d.kind}-${d.kind === "weekend" ? d.fresh?.keys[0] : d.index}`}
            dish={d}
            letter={letterOf(i)}
            onOpen={recipeOf(d.recipeId) ? () => open(d.recipeId) : undefined}
            actions={
              reviewing && isSwappable(d) ? (
                // Pleine largeur sous le nom : les bascules, puis Garder / Autre idée.
                <span className="flex w-full flex-col gap-2 [&>span]:ml-0">
                  {(d.fresh?.canToggle || d.canDouble) && (
                    // Hick : en revue, seuls Garder et Autre idée sont à vue ; les bascules se replient.
                    <details>
                      <summary
                        aria-label={t.review.moreOptionsLabel(d.name)}
                        className="t-small min-h-11 cursor-pointer content-center font-bold underline"
                      >
                        {t.review.moreOptions}
                      </summary>
                      <div className="mt-2">{dishActions(d, undefined, true)}</div>
                    </details>
                  )}
                  <ReviewActions
                    dish={d}
                    pending={pending}
                    onKeep={() => run(() => keepDishAction(view.weekId, d.recipeId, !d.kept))}
                    onOther={() => setSheet({ kind: "alt", dish: d })}
                    onRemove={() =>
                      run(
                        () => removeDishAction(view.weekId, d.kind, d.index),
                        undefined,
                        () => restoreDishAction(view.weekId),
                      )
                    }
                  />
                </span>
              ) : (
                dishActions(d)
              )
            }
          />
        ))}
      </ul>
      {reviewing && (
        <div className="flex flex-col gap-2">
          <Button
            type="button"
            size="lg"
            disabled={pending || validating}
            data-testid="validate-menu"
            onClick={() =>
              startValidate(async () => {
                const res = await validateMenuAction(view.weekId);
                // La page se rafraîchit après l'action (revalidation) : on propose les courses plutôt que d'y sauter.
                if (res.ok)
                  toast(res.data.message, "info", {
                    label: t.review.seeShopping,
                    onClick: () => router.push("/courses"),
                  });
                else toast(res.error, "error");
              })
            }
          >
            {t.review.validate}
          </Button>
          <p className="t-small muted text-center">{t.review.validateHint}</p>
        </div>
      )}
    </section>
  );
  const nextShown = weeks.canPrepareNext && canEdit && !hideBanner;
  const guideLast = mode === "eat" && inWeek;
  const openRecipe = sheet?.kind === "recipe" ? recipeOf(sheet.recipeId) : null;
  const openDish =
    openRecipe && mode === "prep" ? view.dishes.find((d) => d.recipeId === openRecipe.recipeId) : undefined;
  const banner =
    weeks.canPrepareNext && canEdit ? (
      <Card
        tone="peach"
        className="flex flex-wrap items-center justify-between gap-4"
        data-testid="next-week"
      >
        <div className="flex flex-col gap-1.5">
          <p className="t-kicker">{t.nextBanner.kicker}</p>
          <p className="t-2">{t.nextBanner.title}</p>
        </div>
        <LinkButton href={`/semaine/nouvelle?start=${weeks.nextStart}`} size="lg">
          {t.prepareNext}
        </LinkButton>
      </Card>
    ) : frozen ? null : (
      // Session déjà lancée : l'inviter à la lancer n'a plus de sens (le minuteur et l'onglet Session restent).
      <Card
        tone="peach"
        className="flex flex-wrap items-center justify-between gap-4"
        data-testid="week-summary"
      >
        <div className="flex flex-col gap-1.5">
          <p className="t-kicker">{t.sessionBanner.kicker(sessionDay)}</p>
          <p className="t-2">{t.sessionBanner.title(dur(sessionMinutes))}</p>
        </div>
        <LinkButton href="/session" size="lg">
          {t.sessionBanner.go}
        </LinkButton>
      </Card>
    );

  return (
    <>
      <div className="ph">
        <div className="flex flex-col gap-2.5">
          <p className="t-kicker first-letter:uppercase" data-testid="week-title">
            {fr.menu.weekOf(formatShort(view.start))}
          </p>
          <h1 className="t-1 [overflow-wrap:anywhere]">{t.title}</h1>
          <p className="t-small muted" data-testid="menu-greeting">
            {header.greeting}, <span className="break-words">{header.name}</span>
            {tonightName && (
              <>
                {" "}
                {t.tonightLead} <b className="text-ink">{tonightName.toLowerCase()}</b>
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 max-[899px]:w-full">
          {weeks.hasNext && (
            <LinkButton href="/semaine?week=next" variant="secondary" size="sm">
              {t.nextWeek}
            </LinkButton>
          )}
          {/* Le bandeau du jeudi au dimanche met cette action en avant ; sinon, elle reste accessible ici. */}
          {canEdit && weeks.isCurrent && !weeks.hasNext && !nextShown && (
            <LinkButton href={`/semaine/nouvelle?start=${weeks.nextStart}`} variant="secondary" size="sm">
              {t.prepareNext}
            </LinkButton>
          )}
          {weeks.hasCurrent && (
            <LinkButton href="/semaine" variant="outline" size="sm">
              {t.currentWeek}
            </LinkButton>
          )}
          <MoreMenu
            printHref={`/imprimer?week=${view.start}`}
            onRegenerate={editable ? () => router.push(`/semaine/nouvelle?start=${view.start}`) : null}
            settings={canEdit}
            school={!!school}
          />
        </div>
      </div>

      {!guideLast && guide}
      {topSlot}
      {/* Pendant la revue, l'action principale est « Valider mon menu » : pas de second bouton banane. */}
      {!hideBanner && !reviewing && banner}

      {alerts.map((a) => (
        <div
          key={a.day}
          role="status"
          className="callout tone-alerte items-center text-sm font-bold"
          data-testid="menu-alert"
        >
          <span className="callout-ic">
            <Icon name="warning" />
          </span>
          <span className="flex-1">{t.duplicateAlert(fr.days[a.day - 1]!, a.groups.join(", "))}</span>
          {editable && a.dinner && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() => {
                // « Autre idée » sans les bases du repas de la cantine ; tirage au hasard si le plat n'est pas listé.
                const dish = view.dishes.find(
                  (d) => isSwappable(d) && d.kind === a.dinner!.kind && d.index === a.dinner!.index,
                );
                if (dish && isSwappable(dish)) setSheet({ kind: "alt", dish, avoid: a.groups });
                else run(() => swapDish(view.weekId, a.dinner!.kind as SwapKind, a.dinner!.index));
              }}
            >
              {t.swapCanteen}
            </Button>
          )}
        </div>
      ))}

      {editable && (
        <div className="seg self-start" role="group" aria-label={t.mode.label} data-testid="menu-mode">
          {(["eat", "prep"] as const).map((m) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>
              {t.mode[m]}
            </button>
          ))}
        </div>
      )}

      {/* Le conseil envoie vers « Organiser » : inutile quand on y est déjà. */}
      {mode === "eat" && dayTip}

      {mode === "eat" ? (
        <>
          <WeekBoard
            view={view}
            selected={selected}
            onSelect={setSelected}
            onOpen={open}
            // Une ligne par enfant, dans le même ordre chaque jour (vide les jours sans cantine), puis celle de
            // l'école, seulement si la semaine affichée a au moins un mot.
            extraFor={(d) => {
              const rows = canteenKids.map((name) => {
                const c = canteen[d.iso]?.find((x) => x.name === name);
                return c ? <CanteenBlock key={name} entry={c} current={d.day === selected} /> : null;
              });
              if (!school?.items.length) return rows;
              const items = school.items.filter((i) => i.date === d.iso);
              return [
                ...rows,
                items.length ? (
                  <SchoolBlock
                    key="school"
                    items={items}
                    kids={school.kids}
                    today={school.today}
                    canEdit={canEdit}
                    evening={eveningOf(d)}
                    onCake={
                      editable && school.cakeOn ? () => setSheet({ kind: "cake", fromSchool: true }) : null
                    }
                  />
                ) : null,
              ];
            }}
          />
          {school && canEdit && (
            <LinkButton href="/semaine/ecole/ajouter" variant="ghost" size="sm" className="self-start">
              <Icon name="plus" className="ic" />
              {fr.school.add}
            </LinkButton>
          )}
        </>
      ) : (
        <>
          {reviewing && (
            <Card className="flex flex-col gap-4" data-testid="menu-review">
              <div className="flex flex-col gap-1.5">
                <p className="t-kicker">{guide ? t.review.kickerGuided : t.review.kicker}</p>
                <h2 className="t-2">{t.review.title}</h2>
                <p>{t.review.lead}</p>
              </div>
              <div className="flex flex-col gap-2 empty:hidden">
                {!guide && (
                  <>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="t-ui">{t.review.progressLabel}</span>
                      <span className="mono font-bold" aria-live="polite" data-testid="review-progress">
                        {t.review.progress(keptCount, reviewable.length)}
                      </span>
                    </div>
                    <div className="nb-flat h-3.5 bg-surface" aria-hidden="true">
                      <div
                        className="h-full bg-violet"
                        style={{ width: `${reviewable.length ? (keptCount / reviewable.length) * 100 : 0}%` }}
                      />
                    </div>
                  </>
                )}
                {swapsLeft !== null && <p className="t-small">{t.review.swapsLeft(swapsLeft)}</p>}
              </div>
            </Card>
          )}
          {reviewing && dishList}
          {reviewing && editable && (
            <Button
              type="button"
              variant="outline"
              data-testid="add-recipe"
              onClick={() => setSheet({ kind: "add" })}
            >
              <Icon name="plus" className="ic" />
              {fr.sheets.add.cta}
            </Button>
          )}
          <div className="max-w-3xl">
            <PlanGrid
              view={view}
              canEdit={editable}
              pending={pending}
              onGuests={(c) =>
                setSheet({
                  kind: "guests",
                  day: c.day,
                  meal: c.meal,
                  counts: c.counts,
                  custom: c.custom,
                  fromGrid: true,
                })
              }
              onWeekend={(key, batch) => setSheet({ kind: "weekend", key, batch })}
              onSuggest={() => run(() => suggestWeekendAction(view.weekId))}
              onMove={(from, to, after) => run(() => moveAction(view.weekId, from, to), after)}
              cakeLine={
                view.cake ? (
                  <CakeLine cake={view.cake} canEdit={editable} onChange={() => setSheet({ kind: "cake" })} />
                ) : null
              }
            />
          </div>

          {!reviewing && dishList}
        </>
      )}
      {guideLast && guide}

      {sheet?.kind === "alt" && (
        <AlternativesSheet
          weekId={view.weekId}
          dish={sheet.dish}
          avoid={sheet.avoid}
          onAll={() => setSheet({ kind: "replace", dish: sheet.dish })}
          swapsLeft={swapsLeft}
          onClose={() => setSheet(null)}
        />
      )}

      {openRecipe && (
        <RecipeSheet
          recipe={openRecipe}
          pending={pending}
          onFeedback={
            canEdit && eaten(openRecipe.recipeId)
              ? (a) => run(() => feedbackAction(view.weekId, openRecipe.recipeId, a))
              : undefined
          }
          actions={openDish && editable ? dishActions(openDish, () => setSheet(null)) : undefined}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet?.kind === "guests" && (
        <GuestsSheet
          weekId={view.weekId}
          day={sheet.day}
          meal={sheet.meal}
          initial={sheet.counts}
          custom={sheet.custom}
          dish={view.grid.find((c) => c.day === sheet.day && c.meal === sheet.meal)?.name ?? null}
          onRemove={
            sheet.fromGrid
              ? () =>
                  run(
                    () => toggleGridSlot(view.weekId, sheet.day, sheet.meal),
                    () => setSheet(null),
                  )
              : undefined
          }
          onMove={
            sheet.fromGrid &&
            view.days[sheet.day - 1]?.meals.some(
              (m) => m.meal === sheet.meal && !m.removed && m.kind !== "weekend",
            )
              ? () => setSheet({ kind: "move", from: `${sheet.day}-${sheet.meal}` })
              : undefined
          }
          shortcuts={shortcuts}
          childFactor={childFactor}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet?.kind === "move" && (
        <MoveSheet weekId={view.weekId} from={sheet.from} view={view} onClose={() => setSheet(null)} />
      )}
      {sheet?.kind === "weekend" && (
        <RecipePickerSheet
          mode="weekend"
          weekId={view.weekId}
          slot={sheet.key}
          current={view.weekend.find((w) => w.key === sheet.key)?.recipeId ?? null}
          batch={
            sheet.batch
              ? {
                  label: sheet.batch === "add" ? fr.sheets.picker.addBatch : fr.sheets.picker.restoreBatch,
                  onPick: () => {
                    const [d, m] = sheet.key.split("-") as [string, "lunch" | "dinner"];
                    run(
                      () => toggleGridSlot(view.weekId, Number(d), m),
                      () => setSheet(null),
                    );
                  },
                }
              : undefined
          }
          onClose={() => setSheet(null)}
        />
      )}
      {sheet?.kind === "replace" && (
        <RecipePickerSheet
          mode="replace"
          weekId={view.weekId}
          slot=""
          current={null}
          replacing={sheet.dish}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet?.kind === "add" && (
        <RecipePickerSheet
          mode="add"
          weekId={view.weekId}
          slot=""
          current={null}
          freeSlots={view.grid
            .filter((c) => c.state !== "on" && c.state !== "set")
            .map((c) => `${c.day}-${c.meal}`)}
          replaceable={view.dishes
            .filter(
              (d): d is typeof d & { kind: "main" | "simple" } => d.kind === "main" || d.kind === "simple",
            )
            .map((d) => ({ kind: d.kind, index: d.index, name: d.name }))}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet?.kind === "cake" && (
        <RecipePickerSheet
          mode="cake"
          weekId={view.weekId}
          slot=""
          current={view.cake?.id ?? null}
          fromSchool={sheet.fromSchool}
          onClose={() => setSheet(null)}
        />
      )}
    </>
  );
}

/**
 * Actions rares de l'en-tête : imprimer, régénérer la semaine, réglages du menu. Simple liste dépliante (pas de
 * rôle `menu`, qui imposerait la navigation aux flèches) : Tab parcourt les actions, Échap referme.
 */
function MoreMenu({
  printHref,
  onRegenerate,
  settings,
  school,
}: {
  printHref: string;
  onRegenerate: (() => void) | null;
  settings: boolean;
  school: boolean;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key !== "Escape") return;
        setOpen(false);
        // Le focus était peut-être dans la liste, qui disparaît : il revient sur le bouton.
        trigger.current?.focus();
      } else if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  const item = "t-ui flex min-h-11 w-full items-center gap-2 whitespace-nowrap px-3 text-left hover:bg-chip";
  return (
    <div
      ref={box}
      // À droite sur téléphone : la liste s'ouvre vers la gauche, sans sortir de l'écran.
      className="relative ml-auto"
      // Tab au-delà de la dernière action : la liste se referme. Pas sur un relatedTarget vide : Safari ne donne pas
      // le focus à un bouton cliqué, et fermer là ferait perdre le clic sur l'action.
      onBlur={(e) => {
        if (e.relatedTarget && !box.current?.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="iconbtn"
        aria-expanded={open}
        aria-controls={open ? "menu-more" : undefined}
        aria-label={t.more}
        onClick={() => setOpen(!open)}
      >
        <Icon name="more" />
      </button>
      {open && (
        <ul
          id="menu-more"
          className="nb absolute top-12 right-0 z-30 flex w-max flex-col gap-1 bg-surface p-2"
        >
          <li>
            <Link href={printHref} className={item}>
              <Icon name="print" className="size-5" />
              {t.print}
            </Link>
          </li>
          <li>
            <Link href="/semaine/garde-manger" className={item}>
              <Icon name="fridge" className="size-5" />
              {t.pantry}
            </Link>
          </li>
          {school && (
            <li>
              <Link href="/semaine/ecole" className={item}>
                <Icon name="school" className="size-5" />
                {fr.school.title}
              </Link>
            </li>
          )}
          {onRegenerate && (
            <li>
              <button
                type="button"
                className={item}
                onClick={() => {
                  setOpen(false);
                  onRegenerate();
                }}
              >
                <Icon name="sparkle" className="size-5" />
                {fr.menu.regenerate}
              </button>
            </li>
          )}
          {settings && (
            <li>
              <Link href="/settings/menu" className={item}>
                <Icon name="sliders" className="size-5" />
                {t.quickSettings}
              </Link>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

type DragState = { from: string; over: string | null; x: number; y: number; label: string };

/**
 * Glisser-déposer d'un repas sur un autre créneau : à la souris, on glisse ; au doigt, un appui long saisit la case
 * (le défilement reste libre sinon). Lâcher sur une autre case échange les deux créneaux ; Échap annule. Au clavier,
 * « Déplacer ce repas » reste dans la feuille de la case.
 */
function useSlotDrag(onDrop: (from: string, to: string) => void) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const press = useRef<{
    key: string;
    label: string;
    x: number;
    y: number;
    touch: boolean;
    timer?: number;
    active: boolean;
  } | null>(null);
  const justDropped = useRef(false);
  const drop = useRef(onDrop);
  drop.current = onDrop;

  const begin = (x: number, y: number) => {
    const p = press.current;
    if (!p) return;
    p.active = true;
    navigator.vibrate?.(15);
    setDrag({ from: p.key, over: p.key, x, y, label: p.label });
  };

  useEffect(() => {
    const slotAt = (x: number, y: number) =>
      (document.elementFromPoint(x, y)?.closest("[data-slot]") as HTMLElement | null)?.dataset.slot ?? null;
    const cancel = () => {
      if (press.current) clearTimeout(press.current.timer);
      press.current = null;
      setDrag(null);
    };
    const move = (e: PointerEvent) => {
      const p = press.current;
      if (!p) return;
      if (!p.active) {
        const dist = Math.hypot(e.clientX - p.x, e.clientY - p.y);
        // Au doigt, bouger avant l'appui long, c'est faire défiler la page.
        if (p.touch) return void (dist > 10 && cancel());
        if (dist < 6) return;
        begin(e.clientX, e.clientY);
      }
      const over = slotAt(e.clientX, e.clientY);
      setDrag((d) => d && { ...d, x: e.clientX, y: e.clientY, over });
    };
    const up = (e: PointerEvent) => {
      const p = press.current;
      if (!p) return;
      clearTimeout(p.timer);
      if (p.active) {
        justDropped.current = true;
        const to = slotAt(e.clientX, e.clientY);
        if (to && to !== p.key) drop.current(p.key, to);
      }
      press.current = null;
      setDrag(null);
    };
    const touchMove = (e: TouchEvent) => {
      if (press.current?.active) e.preventDefault();
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && cancel();
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", cancel);
    document.addEventListener("touchmove", touchMove, { passive: false });
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", cancel);
      document.removeEventListener("touchmove", touchMove);
      document.removeEventListener("keydown", key);
    };
  }, []);

  /** Rend une case saisissable (`enabled`) ; toute case est une cible grâce à `data-slot`. */
  const bind = (key: string, label: string | null, enabled: boolean) => ({
    "data-slot": key,
    onPointerDown:
      enabled && label
        ? (e: React.PointerEvent) => {
            if (e.pointerType === "mouse" && e.button !== 0) return;
            const touch = e.pointerType !== "mouse";
            press.current = { key, label, x: e.clientX, y: e.clientY, touch, active: false };
            if (touch) press.current.timer = window.setTimeout(() => begin(e.clientX, e.clientY), 350);
          }
        : undefined,
    onContextMenu: (e: React.MouseEvent) => press.current && e.preventDefault(),
  });
  /** Un lâcher n'ouvre pas la feuille de la case : le clic qui suit est avalé. */
  const onClickCapture = (e: React.MouseEvent) => {
    if (!justDropped.current) return;
    justDropped.current = false;
    e.preventDefault();
    e.stopPropagation();
  };
  return { drag, bind, onClickCapture };
}

function PlanGrid({
  view,
  canEdit,
  pending,
  onGuests,
  onWeekend,
  onSuggest,
  onMove,
  cakeLine,
}: {
  view: MenuView;
  canEdit: boolean;
  pending: boolean;
  onGuests: (c: MenuView["grid"][number]) => void;
  /** Choisir une recette pour un créneau ; `batch` : créneau de semaine à prévoir (ou remettre) avec le batch. */
  onWeekend: (key: string, batch?: "add" | "restore") => void;
  onSuggest: () => void;
  /** Repas glissé d'un créneau sur un autre. */
  onMove: (from: string, to: string, after: () => void) => void;
  cakeLine: React.ReactNode;
}) {
  const cell = (d: number, m: "lunch" | "dinner") => view.grid.find((c) => c.day === d && c.meal === m)!;
  // Continuité spatiale : le repas déplacé « saute » sur sa nouvelle case une fois la semaine rechargée.
  const [landed, setLanded] = useState<string | null>(null);
  useEffect(() => {
    if (!landed || pending) return;
    const id = setTimeout(() => setLanded(null), 400);
    return () => clearTimeout(id);
  }, [landed, pending]);
  const { drag, bind, onClickCapture } = useSlotDrag((from, to) => {
    // `after` ne part qu'une fois le déplacement accepté : un refus n'anime rien.
    onMove(from, to, () => setLanded(to));
  });
  const movable = canEdit && !pending;
  // Case saisie (atténuée) ou survolée (cadre pointillé) pendant un glisser-déposer.
  const dragClass = (key: string) =>
    !drag
      ? landed === key && !pending
        ? "slot-land"
        : ""
      : key === drag.from
        ? "opacity-50"
        : key === drag.over
          ? "outline-3 outline-dashed outline-offset-2 outline-ink"
          : "";
  const weekendGaps = view.grid.some((c) => c.day > 5 && c.state === "empty");
  // Placement : écrit en entier pour Tailwind. Position d'un élément : ligne `d` (0 = en-têtes) et colonne `col` sur mobile, transposées dès 560 px.
  const pos =
    "[grid-row:var(--mr)] [grid-column:var(--mc)] max-[559px]:@max-[14rem]:[grid-row:var(--sr)] max-[559px]:@max-[14rem]:[grid-column:var(--sc)] min-[560px]:[grid-row:var(--dr)] min-[560px]:[grid-column:var(--dc)]";
  const at = (d: number, col: number) =>
    ({
      "--mr": d + 1,
      "--mc": col,
      "--dr": col,
      "--dc": d + 1,
      "--sr": 2 * d + (col === 3 ? 1 : 0),
      "--sc": 2,
    }) as React.CSSProperties;
  return (
    <Card padding="cozy" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="t-2">
          {t.grid.title} ·{" "}
          <span data-testid="summary-meals" className="mono">
            {view.plannedMeals}
          </span>{" "}
          {t.board.mealsUnit}
        </h2>
        <span className="t-small flex gap-3">
          <span className="flex items-center gap-1.5">
            <span className="size-3 border-[length:var(--bw)] border-line bg-violet" aria-hidden="true" />{" "}
            {t.grid.batch}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-3 border-[length:var(--bw)] border-line bg-banane" aria-hidden="true" />{" "}
            {t.grid.weekend}
          </span>
        </span>
      </div>
      {/*
        Grille des repas : 7 colonnes (jours) dès 560 px ; en dessous, une ligne par jour et deux colonnes (midi, soir),
        pour garder des cases d'au moins 44 px. Texte très agrandi (moins de 14 rem de large) : une ligne par repas, sinon
        les noms s'écrivent deux lettres par ligne. Chaque case porte son créneau dans son nom accessible.
      */}
      <div className="@container">
        <div
          role="group"
          aria-label={t.grid.title}
          onClickCapture={onClickCapture}
          data-testid="plan-grid"
          className="grid grid-cols-[auto_1fr_1fr] gap-1 select-none [-webkit-touch-callout:none] max-[559px]:@max-[14rem]:grid-cols-[auto_1fr] min-[560px]:grid-cols-[auto_repeat(7,1fr)]"
        >
          {(["lunch", "dinner"] as const).map((m, i) => (
            <span
              key={m}
              aria-hidden="true"
              style={at(0, i + 2)}
              className={`${pos} t-label self-end text-center max-[559px]:@max-[14rem]:hidden min-[560px]:self-center min-[560px]:pr-1 min-[560px]:text-left`}
            >
              {fr.meals[m]}
            </span>
          ))}
          {[1, 2, 3, 4, 5, 6, 7].flatMap((d) => [
            <span
              key={d}
              aria-hidden="true"
              style={at(d, 1)}
              className={`${pos} t-label grid place-items-center px-2 max-[559px]:@max-[14rem]:hidden ${d === view.todayIndex ? "tone-banane" : ""}`}
            >
              {fr.daysAbbr[d - 1]}
            </span>,
            // Une ligne par repas : le jour et le repas devant chaque case.
            ...(["lunch", "dinner"] as const).map((m, i) => (
              <span
                key={`${d}-${m}-label`}
                aria-hidden="true"
                style={at(d, i + 2)}
                className={`t-label hidden [grid-row:var(--sr)] [grid-column:1] content-center px-1 max-[559px]:@max-[14rem]:grid ${d === view.todayIndex ? "tone-banane" : ""}`}
              >
                <span>{fr.daysAbbr[d - 1]}</span>
                <span>{fr.meals[m]}</span>
              </span>
            )),
            ...(["lunch", "dinner"] as const).map((m) => {
              const c = cell(d, m);
              const k = `${d}-${m}`;
              const slot = `${fr.days[d - 1]} ${fr.meals[m].toLowerCase()}`;
              const dnd = bind(k, c.name, movable && (c.state === "on" || c.state === "set"));
              // Week-end cuisiné sur place ; préparé pendant la session, il se lit comme la semaine.
              if (d > 5 && (c.state === "set" || c.state === "empty")) {
                return (
                  <button
                    key={k}
                    {...dnd}
                    style={at(d, m === "lunch" ? 2 : 3)}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => onWeekend(k)}
                    aria-label={c.name ? t.grid.weekendSet(slot, c.name) : t.grid.weekendEmpty(slot)}
                    className={`${pos} ${dragClass(k)} grid min-h-11 w-full min-w-0 place-items-center overflow-hidden rounded-r1 border-[length:var(--bw)] border-line ${
                      c.state === "set" ? "tone-banane" : "tone-surface border-dashed"
                    }`}
                  >
                    {c.state === "set" ? (
                      c.dish !== null ? (
                        <CellDish c={c} />
                      ) : (
                        <Icon name="check" className="size-5" />
                      )
                    ) : canEdit ? (
                      <Icon name="plus" className="size-5" />
                    ) : (
                      "–"
                    )}
                  </button>
                );
              }
              const on = c.state === "on";
              const replace = c.state === "removed";
              if (c.state === "set") {
                return (
                  <button
                    key={k}
                    {...dnd}
                    style={at(d, m === "lunch" ? 2 : 3)}
                    type="button"
                    disabled={!canEdit}
                    aria-haspopup="dialog"
                    onClick={() => onWeekend(k)}
                    aria-label={t.grid.weekendSet(slot, c.name ?? "")}
                    className={`${pos} ${dragClass(k)} grid min-h-11 w-full min-w-0 place-items-center overflow-hidden rounded-r1 border-[length:var(--bw)] border-line tone-banane`}
                  >
                    {c.dish !== null ? <CellDish c={c} /> : <Icon name="check" className="size-5" />}
                  </button>
                );
              }
              return (
                <button
                  key={k}
                  {...dnd}
                  style={at(d, m === "lunch" ? 2 : 3)}
                  type="button"
                  disabled={!canEdit || pending}
                  aria-pressed={on}
                  aria-haspopup="dialog"
                  onClick={() => (on ? onGuests(c) : onWeekend(k, replace ? "restore" : "add"))}
                  aria-label={
                    on
                      ? t.grid.on(slot, c.name ?? "", c.counts.a + c.counts.c)
                      : replace
                        ? t.grid.removedCell(slot)
                        : t.grid.off(slot)
                  }
                  className={`${pos} ${dragClass(k)} mono grid min-h-11 w-full min-w-0 place-items-center overflow-hidden rounded-r1 border-[length:var(--bw)] border-line ${
                    // Le jour courant est signalé par l'en-tête de colonne : le jaune reste celui du « jour même ».
                    on
                      ? "tone-violet"
                      : replace
                        ? "tone-yellow border-dashed border-violet"
                        : "tone-chip muted"
                  }`}
                >
                  {on ? <CellDish c={c} /> : "–"}
                </button>
              );
            }),
          ])}
        </div>
      </div>
      {canEdit && <p className="t-small muted">{t.grid.dragHint}</p>}
      {drag && (
        <span
          aria-hidden="true"
          className="nb-sm tone-banane t-small pointer-events-none fixed z-[60] -translate-x-1/2 -translate-y-[130%] px-3 py-1.5 font-bold"
          style={{ left: drag.x, top: drag.y }}
        >
          {drag.label}
        </span>
      )}
      {canEdit && weekendGaps && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="t-small muted flex-1">{t.weekend.lead}</p>
          <Button type="button" variant="outline" size="sm" disabled={pending} onClick={onSuggest}>
            <Icon name="sparkle" className="size-5" />
            {t.weekend.suggest}
          </Button>
        </div>
      )}
      {cakeLine}
    </Card>
  );
}

/**
 * Contenu d'une case occupée : la lettre du plat (la même que dans « Plats de la semaine ») et, sur mobile où la case
 * est large, son nom. Les convives n'apparaissent que s'ils changent de l'habitude.
 */
function CellDish({ c }: { c: MenuView["grid"][number] }) {
  return (
    <span className="flex w-full min-w-0 items-center justify-center gap-1.5 overflow-hidden px-1.5 py-1">
      {c.dish !== null && <span className="shrink-0 text-base font-bold">{letterOf(c.dish)}</span>}
      {/* Texte blanc sur violet : 16 px gras au minimum (design system). */}
      <span className="min-w-0 font-sans text-base leading-tight font-bold break-words hyphens-auto [hyphenate-limit-chars:10] max-[359px]:[hyphenate-limit-chars:6] max-[559px]:@max-[14rem]:[hyphenate-limit-chars:6] min-[560px]:hidden">
        {c.name}
      </span>
      {c.custom && (
        <span className="t-small underline decoration-2 underline-offset-4">{c.counts.a + c.counts.c}</span>
      )}
    </span>
  );
}

function CakeLine({
  cake,
  canEdit,
  onChange,
}: {
  cake: NonNullable<MenuView["cake"]>;
  canEdit: boolean;
  onChange: () => void;
}) {
  return (
    <div className="nb-sm tone-yellow flex flex-wrap items-center gap-3 p-4">
      <Icon name="cake" className="size-6 shrink-0" />
      <p className="t-ui flex-1">
        <b>{t.cake(fr.days[cake.day - 1]!)}</b> {cake.name.toLowerCase()} · {cake.parts}
      </p>
      {canEdit && (
        <Button type="button" variant="outline" size="sm" onClick={onChange}>
          {t.change}
        </Button>
      )}
    </div>
  );
}

/** Un plat de la semaine : photo et nom ouvrent sa recette ; Doubler et Changer restent à portée. */
/** Pastille-lettre d'un plat, reprise dans la grille « Repas à prévoir ». */
function Letter({ letter }: { letter: string }) {
  return (
    <span
      aria-hidden="true"
      className="mono nb-flat tone-surface grid size-6 shrink-0 place-items-center text-sm font-bold"
    >
      {letter}
    </span>
  );
}

function DishRow({
  dish,
  letter,
  onOpen,
  actions,
}: {
  dish: DishCard;
  letter: string;
  onOpen?: () => void;
  actions: React.ReactNode;
}) {
  const head = (
    <>
      {dish.photo && (
        <RecipeImage photo={dish.photo} sizes="96px" decorative className="nb-flat w-20 shrink-0" />
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <b className="t-3 flex items-start gap-2">
          <Letter letter={letter} />
          <span>
            <Flag flag={dish.flag} />
            {dish.name}
          </span>
        </b>
        <span className="t-small mono">{dish.when}</span>
        <span className="t-small muted">{dish.detail}</span>
      </span>
    </>
  );
  return (
    <li
      className={`nb flex flex-wrap items-center gap-3 p-3 ${dish.kind === "weekend" ? "tone-banane" : "tone-surface"}`}
    >
      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-4 text-left"
        >
          <span className="sr-only">{t.openRecipeLead}</span>
          {head}
          <Icon name="chevronRight" className="shrink-0" />
        </button>
      ) : (
        <span className="flex min-w-0 flex-1 items-center gap-4">{head}</span>
      )}
      {actions}
    </li>
  );
}

/** Revue du menu proposé : garder le plat, ou voir d'autres idées pour les mêmes repas. */
function ReviewActions({
  dish,
  pending,
  onKeep,
  onOther,
  onRemove,
}: {
  dish: DishCard;
  pending: boolean;
  onKeep: () => void;
  onOther: () => void;
  onRemove: () => void;
}) {
  return (
    <span className="grid w-full grid-cols-2 gap-2 min-[560px]:max-w-sm">
      <Button
        type="button"
        variant={dish.kept ? "secondary" : "outline"}
        size="sm"
        aria-pressed={dish.kept}
        aria-label={t.review.keepLabel(dish.name)}
        disabled={pending}
        onClick={onKeep}
      >
        <Icon name="check" className="size-5" />
        {dish.kept ? t.review.kept : t.review.keep}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-haspopup="dialog"
        aria-label={t.review.otherLabel(dish.name)}
        disabled={pending}
        onClick={onOther}
      >
        {t.review.other}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="col-span-2"
        aria-label={t.review.removeLabel(dish.name)}
        disabled={pending}
        onClick={onRemove}
      >
        <Icon name="close" className="size-5" />
        {t.review.remove}
      </Button>
    </span>
  );
}

/** Doubler (pour le congélateur) et Changer : absents d'une semaine figée, l'appelant ne les rend pas. */
function DishActions({
  dish,
  pending,
  onDouble,
  onFresh,
  onSwap,
  hideSwap = false,
}: {
  dish: DishCard;
  pending: boolean;
  onDouble: () => void;
  onFresh: () => void;
  onSwap: () => void;
  /** Revue du menu : « Autre idée » remplace « Changer ». */
  hideSwap?: boolean;
}) {
  if (hideSwap && !dish.fresh?.canToggle && !dish.canDouble) return null;
  return (
    <span className="ml-auto flex flex-wrap items-center gap-2">
      {dish.fresh?.canToggle && (
        <button
          type="button"
          aria-label={dish.fresh.on ? t.batchLabel(dish.name) : t.freshLabel(dish.name)}
          disabled={pending}
          onClick={onFresh}
          className="chiptg"
        >
          {dish.fresh.on ? t.toBatch : t.toFresh}
        </button>
      )}
      {dish.canDouble && (
        <button
          type="button"
          aria-pressed={dish.doubled}
          disabled={pending}
          onClick={onDouble}
          className="chiptg"
        >
          <Icon name="snow" className="size-5" />
          {t.double}
        </button>
      )}
      {!hideSwap && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={onSwap}
          aria-label={`${t.change} ${dish.name}`}
        >
          {t.change}
        </Button>
      )}
    </span>
  );
}
