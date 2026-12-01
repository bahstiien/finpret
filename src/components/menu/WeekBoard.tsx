"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Difficulty } from "@/components/ui/Extras";
import { Pill } from "@/components/ui/Pill";
import { RecipeImage } from "@/components/ui/RecipeImage";
import { fr } from "@/i18n/fr";
import type { MealView, MenuView } from "@/server/menu-view";
import { Flag } from "./Flag";

const t = fr.menuScreen;

/**
 * Repas d'une carte-jour, en lecture : toucher la carte ouvre la recette (ingrédients, matériel, étapes).
 * Seul le nom du plat est un bouton, étiré sur toute la carte : l'étiquette et la consigne du jour restent du texte
 * lu normalement par les lecteurs d'écran. Chaque plat montre sa difficulté et ce qu'il reste à faire le jour même.
 */
function MealBlock({
  meal: m,
  priority = false,
  onOpen,
}: {
  meal: MealView;
  /** Première photo visible au chargement : chargée tout de suite (LCP mobile). */
  priority?: boolean;
  onOpen?: (recipeId: string) => void;
}) {
  const open = onOpen && !m.removed;
  const name = (
    <>
      <Flag flag={m.flag} />
      {m.name}
    </>
  );
  return (
    <div
      data-testid={`meal-${m.key}`}
      className={`relative flex flex-col gap-2 border-t-[length:var(--bw)] border-line p-3 ${m.removed ? "tone-yellow border-dashed border-violet" : open ? "hover:bg-chip" : ""}`}
    >
      {m.photo && (
        <RecipeImage
          photo={m.photo}
          sizes="(min-width: 900px) 280px, 80vw"
          decorative
          priority={priority}
          className={`-mx-3 -mt-3 mb-1 aspect-[16/10] border-b-[length:var(--bw)] border-line ${m.removed ? "opacity-40 grayscale" : ""}`}
        />
      )}
      <span className="t-label">
        {m.removed ? `${m.label.split(" · ")[0]} · ${t.removedLabel}` : m.label}
      </span>
      {open ? (
        <button
          type="button"
          aria-label={t.openRecipe(m.name)}
          onClick={() => onOpen(m.recipeId)}
          // Le ::after couvre la carte : toute la carte reste cliquable, le focus encadre la carte.
          className="t-3 cursor-pointer text-left after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:[outline:3px_solid_var(--focus)] focus-visible:after:[outline-offset:-3px]"
        >
          {name}
        </button>
      ) : (
        <span className={`t-3 ${m.removed ? "line-through" : ""}`}>{name}</span>
      )}
      {!m.removed && m.difficulty >= 1 && m.difficulty <= 4 && (
        <span className="t-small flex items-center gap-2" data-testid="meal-difficulty">
          <Difficulty level={m.difficulty as 1 | 2 | 3 | 4} />
          {fr.menuView.difficulty.levels[m.difficulty - 1]}
        </span>
      )}
      {!m.removed && m.how && <p className="t-small muted">{m.how}</p>}
      {/* Convives affichés seulement s'ils changent de l'habitude. */}
      {m.guestsCustom && (
        <span className="flex">
          <Pill className="mono max-w-full !whitespace-normal !leading-tight">{m.guests}</Pill>
        </span>
      )}
    </div>
  );
}

/** Lignes de la grille d'une carte-jour, partagées par toute la semaine (subgrid) : en-tête, midi, soir, goûter,
 * décongélation, puis un bloc de cantine par enfant. Une section commence ainsi à la même hauteur chaque jour. */
const FIXED_ROWS = 5;
/** Carte (et son enveloppe) sur toute la hauteur de la grille, en reprenant ses lignes. */
const SPAN_ALL = { gridRow: "1 / -1", gridTemplateRows: "subgrid" } as const;

function DayCard({
  day,
  today,
  selected,
  lead,
  cake,
  extras,
  kidRows,
  onSelect,
  onOpen,
}: {
  day: MenuView["days"][number];
  today: boolean;
  selected: boolean;
  /** Carte affichée en premier au chargement : sa première photo est prioritaire. */
  lead: boolean;
  cake: MenuView["cake"];
  /** Blocs de cantine du jour (un par enfant). */
  extras: React.ReactNode[];
  /** Nombre de lignes de cantine de la semaine (le jour qui en a le plus). */
  kidRows: number;
  onSelect: () => void;
  onOpen: (recipeId: string) => void;
}) {
  const weekend = day.day > 5;
  const meals = day.meals;
  const label = `${fr.daysAbbr[day.day - 1]} ${Number(day.iso.slice(8))}${today ? ` · ${t.today}` : ""}`;
  const slot = (meal: "lunch" | "dinner") => (
    <div className="flex flex-col">
      {meals
        .filter((m) => m.meal === meal)
        .map((m) => (
          <MealBlock
            key={m.key}
            meal={m}
            priority={lead && m === meals.find((x) => x.photo)}
            onOpen={onOpen}
          />
        ))}
    </div>
  );
  return (
    <article
      style={SPAN_ALL}
      className={`nb tone-surface grid w-full ${selected ? "outline-3 outline-offset-3 outline-violet" : ""}`}
    >
      <header className={today ? "tone-banane" : weekend ? "tone-menu" : "tone-dark"}>
        <h2 className="t-kicker">
          {/* Toute la bande d'en-tête est la cible (44 px de haut au moins). */}
          <button
            type="button"
            onClick={onSelect}
            aria-pressed={selected}
            aria-label={`${fr.days[day.day - 1]} ${Number(day.iso.slice(8))}${today ? `, ${t.today}` : ""}`}
            className="flex min-h-11 w-full cursor-pointer items-center px-3 uppercase underline-offset-4 hover:underline"
          >
            {label}
          </button>
        </h2>
      </header>
      {meals.length === 0 && !(selected && cake) ? (
        <p className="t-small muted border-t-[length:var(--bw)] border-line p-3">
          {weekend ? t.weekendEmpty : t.noMeal}
        </p>
      ) : (
        slot("lunch")
      )}
      {slot("dinner")}
      {selected && cake ? (
        <div className="flex flex-col gap-1 border-t-[length:var(--bw)] border-line p-3">
          <span className="t-label">{t.cakeLabel}</span>
          <b className="t-3">{cake.name}</b>
          <p className="t-small muted">
            {cake.parts}. {cake.kid}
          </p>
        </div>
      ) : (
        <div />
      )}
      {/* Le rappel de décongélation, sur le jour choisi seulement ; la cantine, sur chaque jour. */}
      {selected && day.thaw.length > 0 ? (
        <div className="border-t-[length:var(--bw)] border-line p-3">
          <p
            className="nb-sm tone-yellow t-small flex items-center gap-2 px-3 py-2"
            data-testid="thaw-reminder"
          >
            <Icon name="snow" className="size-5 shrink-0" />
            <span>
              <b>{today ? t.thawTonight : t.thawEve}</b> {t.thaw(day.thaw)}
            </span>
          </p>
        </div>
      ) : (
        <div />
      )}
      {Array.from({ length: kidRows }, (_, i) => (
        <div
          key={i}
          className={`flex flex-col px-3 ${i === 0 && extras.length ? "border-t-[length:var(--bw)] border-line pt-3" : ""} ${i === kidRows - 1 ? "pb-3" : "pb-2"}`}
        >
          {extras[i]}
        </div>
      ))}
    </article>
  );
}

/** Défilement animé, sauf si la personne a demandé de réduire les animations (WCAG 2.3.3). */
const scrollBehavior = (): ScrollBehavior =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

/**
 * Semaine en carrousel de cartes-jours, en lecture (vue « Au jour le jour ») : les sept jours défilent à l'horizontale.
 * Chaque carte montre ses plats (difficulté, consigne du jour) et la cantine ; la carte du jour sélectionné porte en
 * plus le goûter et la décongélation. Toucher un repas ouvre sa recette.
 */
export function WeekBoard({
  view,
  selected,
  onSelect,
  extraFor,
  onOpen,
}: {
  view: MenuView;
  selected: number;
  onSelect: (day: number) => void;
  /** Blocs ajoutés en bas d'une carte-jour, un par ligne (menu de la cantine de chaque enfant). */
  extraFor?: (day: MenuView["days"][number]) => React.ReactNode[];
  onOpen: (recipeId: string) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const days = view.days;
  const extras = days.map((d) => extraFor?.(d) ?? []);
  const kidRows = Math.max(0, ...extras.map((e) => e.length));
  // Jour affiché au chargement (le carrousel s'y cale) : sa première photo est la plus grande image visible.
  const [leadDay] = useState(selected);
  const [edges, setEdges] = useState({ start: true, end: false });

  const updateEdges = useCallback(() => {
    const el = track.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  }, []);

  // Amène le jour sélectionné au début de la bande s'il n'est pas entièrement visible, sans faire défiler la page.
  useEffect(() => {
    const el = track.current;
    const card = el?.querySelector<HTMLElement>(`[data-day="${selected}"]`);
    if (el && card) {
      const hidden =
        card.offsetLeft < el.scrollLeft ||
        card.offsetLeft + card.offsetWidth > el.scrollLeft + el.clientWidth;
      if (hidden) el.scrollTo({ left: card.offsetLeft - 4, behavior: scrollBehavior() });
    }
    updateEdges();
  }, [selected, updateEdges]);

  // Une page à la fois : autant de jours qu'il en tient à l'écran (le magnétisme cale la bande sur une carte).
  const step = (dir: 1 | -1) => {
    const el = track.current;
    const card = el?.querySelector<HTMLElement>("[data-day]");
    if (!el || !card) return;
    const perPage = Math.max(1, Math.floor(el.clientWidth / (card.offsetWidth + 16)));
    el.scrollBy({ left: dir * perPage * (card.offsetWidth + 16), behavior: scrollBehavior() });
  };

  return (
    <div className="flex flex-col gap-3" data-testid="week-board">
      <div className="hidden justify-end gap-2 min-[700px]:flex">
        <button
          type="button"
          className="iconbtn"
          aria-label={t.board.prev}
          disabled={edges.start}
          onClick={() => step(-1)}
        >
          <Icon name="arrowBack" />
        </button>
        <button
          type="button"
          className="iconbtn"
          aria-label={t.board.next}
          disabled={edges.end}
          onClick={() => step(1)}
        >
          <Icon name="arrowRight" />
        </button>
      </div>
      <div
        ref={track}
        onScroll={updateEdges}
        // Bande focusable et nommée : les flèches du clavier la font défiler, même sans les boutons (sous 700 px).
        role="region"
        aria-label={t.board.track}
        tabIndex={0}
        // Grille en colonnes : les cartes partagent leurs lignes (subgrid), les sections s'alignent d'un jour à l'autre.
        className="relative -mx-1 grid snap-x snap-mandatory gap-x-4 overflow-x-auto px-1 pt-1 pb-4 motion-safe:scroll-smooth"
        style={{
          gridAutoFlow: "column",
          gridAutoColumns: "min(78vw, 280px)",
          gridTemplateRows: `repeat(${FIXED_ROWS + kidRows}, auto)`,
        }}
      >
        {days.map((d, i) => (
          <div key={d.day} data-day={d.day} className="grid snap-start" style={SPAN_ALL}>
            <DayCard
              day={d}
              today={d.day === view.todayIndex}
              selected={selected === d.day}
              lead={d.day === leadDay}
              cake={view.cake && view.cake.day === d.day ? view.cake : null}
              extras={extras[i]!}
              kidRows={kidRows}
              onSelect={() => onSelect(d.day)}
              onOpen={onOpen}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
