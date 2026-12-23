"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { countryLabel } from "@/engine/passport";
import { useCallback, useDeferredValue, useEffect, useMemo, useState, useTransition } from "react";
import { Flag } from "@/components/menu/Flag";
import { FeedbackChips } from "@/components/menu/Sheets";
import { useMenuAction } from "@/components/menu/useMenuAction";
import { Button } from "@/components/ui/Button";
import { ChipToggle } from "@/components/ui/Controls";
import { FormMessage, SelectField } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { fr } from "@/i18n/fr";
import { formatShort } from "@/lib/dates";
import { FEATURES } from "@/lib/features";
import { isNetworkError } from "@/lib/network-error";
import { type RecipeDetails, recipeDetailsAction } from "@/server/actions/discover";
import { deleteImportedRecipe } from "@/server/actions/imports";
import { feedbackAction, replaceDishAction, setCakeAction, setWeekendAction } from "@/server/actions/menu";
import type { Flag as FlagData } from "@/server/menu-view";
import { buttonClass } from "@/components/ui/Button";
import { EmptyState, PageHeader } from "@/components/ui/Layout";
import { Card } from "@/components/ui/Card";
import { RecipeImage } from "@/components/ui/RecipeImage";
import type { RecipePhoto } from "@/seo/images";
import { FIRST } from "./first";
import { SuggestSheet } from "./SuggestSheet";

const t = fr.discover;
const empty = fr.gettingStarted.empty;

export type DiscoverRecipe = {
  id: string;
  kind: "main" | "soup" | "simple" | "cake";
  name: string;
  short: string;
  /** Photo du plat (recettes du catalogue illustrées) ; null pour les imports et les recettes sans visuel. */
  photo: Pick<RecipePhoto, "src" | "bg"> | null;
  description: string | null;
  flag: FlagData;
  region: string | null;
  /** Code pays de la recette (filtre du passeport des saveurs). */
  origin: string | null;
  seasonal: boolean;
  kcal: number;
  protein: number;
  freezes: boolean;
  favorite: boolean;
  /** Avis du foyer (même retour rapide que la fiche de la semaine). */
  feedback: { rating: 1 | -1 | null; kids: boolean; long: boolean };
  /** Déjà cuisinée par le foyer : nombre de fois et dernière date (AAAA-MM-JJ). */
  cooked: { times: number; last: string } | null;
  imported: boolean;
  /** Recette du foyer : site d'origine (null si saisie à la main). */
  source: { name: string | null; url: string | null } | null;
  /** Au menu de la semaine en cours ou préparée (suppression avec confirmation renforcée). */
  inWeek: boolean;
  /** Macros inconnues (import sans nutrition). */
  macrosUnknown: boolean;
  /** Numéros dans `ingredientNames`, pour la recherche. Quantités, étapes et allergènes : `recipeDetailsAction`. */
  ingredients: number[];
  excluded: boolean;
  /** Faux : régime ou allergie. Une recette exclue pour un seul appareil absent reste dans « Mes recettes » et « Déjà faites ». */
  dietOk: boolean;
  reasons: string[];
  diets: string[];
};

/** Plat déjà prévu dans la semaine, que « Mettre au menu » peut remplacer. */
export type PlannedDish = {
  kind: "main" | "soup" | "simple";
  index: number;
  id: string;
  name: string;
  /** Repas concernés, ex. « lundi midi, mardi soir ». */
  when: string;
};

type Breakfast = {
  id: string;
  name: string;
  description: string;
  type: "sucre" | "sale";
  kcal: number;
  protein: number;
  photo: RecipePhoto | null;
};

const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Cartes affichées par paquet : tout rendre d'un coup (900+ cartes) faisait ramer la saisie. */
const PAGE = 24;

const byLastCooked = (a: DiscoverRecipe, b: DiscoverRecipe) =>
  (b.cooked?.last ?? "").localeCompare(a.cooked?.last ?? "");

export function DiscoverScreen({
  first,
  rest,
  ingredientNames,
  breakfasts,
  regions,
  week,
  dishes,
  hasRestrictions,
  canEdit,
  openId,
  openPlan,
  initialOrigin,
  tip,
}: {
  dishes: PlannedDish[];
  /** Bulle de la prise en main, ancrée sous le titre. */
  tip?: React.ReactNode;
  /** Recettes affichées à l'arrivée (premières cartes, « Mes recettes », « Déjà faites », lien direct). */
  first: DiscoverRecipe[];
  /** Toutes les recettes, `first` comprises, dans le même ordre : elles arrivent après l'affichage. */
  rest: Promise<DiscoverRecipe[]>;
  ingredientNames: string[];
  breakfasts: Breakfast[];
  regions: string[];
  week: { id: string; start: string } | null;
  hasRestrictions: boolean;
  canEdit: boolean;
  /** Lien direct vers une recette (après un import) ; `openPlan` ouvre aussi « Mettre au menu ». */
  openId: string | null;
  openPlan: boolean;
  /** `?origin=jp` : catalogue filtré sur un pays (tampon vide du passeport). */
  initialOrigin: string | null;
}) {
  const [all, setAll] = useState<DiscoverRecipe[] | null>(null);
  useEffect(() => {
    let stale = false;
    rest.then((list) => !stale && setAll(list));
    return () => {
      stale = true;
    };
  }, [rest]);
  const recipes = all ?? first;
  const [segment, setSegment] = useState<"recipes" | "breakfasts">("recipes");
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState("");
  const [origin, setOrigin] = useState(initialOrigin ?? "");
  const [kind, setKind] = useState("");
  const [seasonal, setSeasonal] = useState(false);
  const [favorites, setFavorites] = useState(false);
  const [vegetarian, setVegetarian] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [mine, setMine] = useState(false);
  const [done, setDone] = useState(false);
  const [target, setTarget] = useState<DiscoverRecipe | null>(
    openPlan && week ? (recipes.find((r) => r.id === openId && !r.excluded) ?? null) : null,
  );

  // Suggestion à l'équipe : `null` = nouvelle recette, une recette = correction de celle-ci.
  const [suggest, setSuggest] = useState<{ id: string; name: string } | null | undefined>(undefined);

  useEffect(() => {
    if (openId)
      document.querySelector(`[data-testid="recipe-${openId}"]`)?.scrollIntoView({ block: "center" });
  }, [openId]);

  // La saisie reste fluide : le filtrage suit avec un temps de retard si besoin.
  const search = normalize(useDeferredValue(query).trim());
  const haystack = useMemo(
    () =>
      new Map(
        recipes.map((r) => [
          r.id,
          normalize([r.name, ...r.ingredients.map((i) => ingredientNames[i])].join("\n")),
        ]),
      ),
    [recipes, ingredientNames],
  );
  const list = useMemo(() => {
    const q = search;
    return recipes.filter(
      (r) =>
        // Une recette du foyer reste visible même exclue : c'est là qu'on la corrige.
        (showAll || !r.excluded || r.imported) &&
        (!q || haystack.get(r.id)!.includes(q)) &&
        (!region || r.region === region) &&
        (!origin || r.origin === origin) &&
        (!kind || r.kind === kind) &&
        (!seasonal || r.seasonal) &&
        (!favorites || r.favorite) &&
        (!mine || r.imported) &&
        (!done || r.cooked) &&
        (!vegetarian || r.diets.includes("vegetarien")),
    );
  }, [recipes, haystack, search, region, origin, kind, seasonal, favorites, mine, done, vegetarian, showAll]);

  // « Mes recettes » : favoris (« à refaire ») et recettes du foyer, en tête tant qu'aucun filtre n'est actif.
  const idle =
    !search && !region && !origin && !kind && !seasonal && !favorites && !mine && !done && !vegetarian;
  const mineList = useMemo(() => recipes.filter((r) => r.imported || (r.dietOk && r.favorite)), [recipes]);
  const mineIds = new Set(mineList.map((r) => r.id));
  // « Déjà faites » : les plats cuisinés hors « Mes recettes », les plus récents d'abord ; la puce montre tout.
  const doneAll = useMemo(() => recipes.filter((r) => r.dietOk && r.cooked).sort(byLastCooked), [recipes]);
  const doneList = doneAll.filter((r) => !mineIds.has(r.id)).slice(0, 6);
  const doneIds = new Set(doneList.map((r) => r.id));
  const shown = idle
    ? list.filter((r) => !mineIds.has(r.id) && !doneIds.has(r.id))
    : done
      ? [...list].sort(byLastCooked)
      : list;
  // Nombre de cartes affichées, remis à un paquet dès qu'un filtre change.
  const filterKey = [
    segment,
    search,
    region,
    origin,
    kind,
    seasonal,
    favorites,
    mine,
    done,
    vegetarian,
    showAll,
  ].join("|");
  const [more, setMore] = useState({ key: filterKey, n: FIRST });
  const limit = more.key === filterKey ? more.n : FIRST;
  // La recette visée par un lien direct reste rendue même hors du premier paquet.
  const visible = shown.filter((r, i) => i < limit || r.id === openId);

  const bfList = breakfasts.filter(
    (b) => !query.trim() || normalize(b.name).includes(normalize(query.trim())),
  );
  const total = segment === "recipes" ? shown.length : bfList.length;

  return (
    <>
      <PageHeader
        title={fr.nav.discover}
        actions={
          <>
            <Button type="button" variant="outline" onClick={() => setSuggest(null)}>
              {fr.suggest.newButton}
            </Button>
            {canEdit && FEATURES.recipeImport && (
              <Link href="/decouvrir/import" className={buttonClass()}>
                {t.importCta}
              </Link>
            )}
          </>
        }
      />
      {tip}
      <div role="tablist" aria-label={t.segments} className="seg self-start">
        {(["recipes", "breakfasts"] as const).map((s) => (
          <button
            key={s}
            role="tab"
            aria-selected={segment === s}
            type="button"
            onClick={() => setSegment(s)}
            className="aria-selected:!bg-[var(--sel)] aria-selected:!text-[var(--on-sel)]"
          >
            {t.segmentLabels[s]}
          </button>
        ))}
      </div>
      <label htmlFor="discover-search" className="sr-only">
        {t.search}
      </label>
      <input
        id="discover-search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t.search}
        className="input"
      />

      {segment === "recipes" ? (
        <>
          {origin && (
            <button
              type="button"
              onClick={() => setOrigin("")}
              data-testid="origin-chip"
              className="chiptg self-start"
              aria-pressed="true"
            >
              {t.originChip(countryLabel(origin))}
              <Icon name="close" className="size-4" label={t.clearOrigin} />
            </button>
          )}
          <div className="flex flex-wrap items-end gap-3">
            <SelectField
              id="region"
              label={t.region}
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="min-w-40"
            >
              <option value="">{t.all}</option>
              {regions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="kind"
              label={t.type}
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              className="min-w-40"
            >
              <option value="">{t.all}</option>
              {(["main", "soup", "simple", "cake"] as const).map((k) => (
                <option key={k} value={k}>
                  {t.kinds[k]}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="flex flex-wrap gap-2">
            <ChipToggle pressed={seasonal} onToggle={() => setSeasonal(!seasonal)}>
              {t.seasonal}
            </ChipToggle>
            <ChipToggle pressed={favorites} onToggle={() => setFavorites(!favorites)}>
              {t.favorites}
            </ChipToggle>
            {doneAll.length > 0 && (
              <ChipToggle pressed={done} onToggle={() => setDone(!done)}>
                {t.done}
              </ChipToggle>
            )}
            {recipes.some((r) => r.imported) && (
              <ChipToggle pressed={mine} onToggle={() => setMine(!mine)}>
                {t.mine}
              </ChipToggle>
            )}
            <ChipToggle pressed={vegetarian} onToggle={() => setVegetarian(!vegetarian)}>
              {t.vegetarian}
            </ChipToggle>
            {hasRestrictions && (
              <ChipToggle pressed={showAll} onToggle={() => setShowAll(!showAll)}>
                {t.showAll}
              </ChipToggle>
            )}
          </div>
          {idle && (
            <section
              className="flex flex-col gap-3"
              aria-labelledby="my-recipes-title"
              data-testid="my-recipes"
            >
              <div>
                <h2 id="my-recipes-title" className="t-2">
                  {t.myRecipes}
                </h2>
                <p className="t-small muted">{t.myRecipesHint}</p>
              </div>
              {mineList.length ? (
                <ul className="grid gap-3 min-[900px]:grid-cols-2">
                  {mineList.map((r) => (
                    <RecipeCard
                      key={r.id}
                      recipe={r}
                      canPlan={!!week}
                      canEdit={canEdit}
                      open={r.id === openId}
                      onPlan={() => setTarget(r)}
                      onSuggest={() => setSuggest({ id: r.id, name: r.short })}
                    />
                  ))}
                </ul>
              ) : (
                <p className="callout text-sm">{t.myRecipesEmpty}</p>
              )}
              {doneList.length > 0 && (
                <div className="flex flex-col gap-3" data-testid="done-recipes">
                  <div>
                    <h2 className="t-2">{t.done}</h2>
                    <p className="t-small muted">{t.doneHint}</p>
                  </div>
                  <ul className="grid gap-3 min-[900px]:grid-cols-2">
                    {doneList.map((r) => (
                      <RecipeCard
                        key={r.id}
                        recipe={r}
                        canPlan={!!week}
                        canEdit={canEdit}
                        open={r.id === openId}
                        onPlan={() => setTarget(r)}
                        onSuggest={() => setSuggest({ id: r.id, name: r.short })}
                      />
                    ))}
                  </ul>
                  {doneAll.length > doneList.length && (
                    <Button type="button" className="self-start" onClick={() => setDone(true)}>
                      {t.doneSeeAll(doneAll.length)}
                    </Button>
                  )}
                </div>
              )}
              <h2 className="t-2">{t.allRecipes}</h2>
            </section>
          )}
          <p className="t-small muted mono" aria-live="polite">
            {all ? t.count(shown.length) : fr.sheets.loading}
          </p>
          {all && list.length === 0 && (
            <EmptyState
              icon={favorites && !query.trim() ? "sparkle" : "search"}
              title={(favorites && !query.trim() ? empty.discoverNoFavorite : empty.discoverNoResult).title}
              action={
                <Button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setRegion("");
                    setOrigin("");
                    setKind("");
                    setSeasonal(false);
                    setFavorites(false);
                    setVegetarian(false);
                    setShowAll(false);
                    setMine(false);
                    setDone(false);
                  }}
                >
                  {(favorites && !query.trim() ? empty.discoverNoFavorite : empty.discoverNoResult).action}
                </Button>
              }
            >
              {(favorites && !query.trim() ? empty.discoverNoFavorite : empty.discoverNoResult).text}
            </EmptyState>
          )}
          <ul className="stagger grid gap-3 min-[900px]:grid-cols-2" data-testid="discover-list">
            {visible.map((r) => (
              <RecipeCard
                key={r.id}
                recipe={r}
                canPlan={!!week}
                canEdit={canEdit}
                open={r.id === openId}
                onPlan={() => setTarget(r)}
                onSuggest={() => setSuggest({ id: r.id, name: r.short })}
              />
            ))}
          </ul>
        </>
      ) : (
        <ul className="grid gap-3 min-[900px]:grid-cols-2">
          {bfList.slice(0, limit).map((b) => (
            <Card as="li" padding="cozy" key={b.id} className="flex flex-col gap-2">
              {b.photo && (
                <RecipeImage
                  photo={b.photo}
                  sizes="(min-width: 900px) 45vw, 100vw"
                  decorative
                  className="card-photo aspect-[16/10]"
                />
              )}
              <span className="pill tone-violet self-start">{t.breakfastTypes[b.type]}</span>
              <h2 className="t-3">{b.name}</h2>
              <p className="muted">{b.description}</p>
              <p className="t-small mono">{t.macros(b.kcal, b.protein)}</p>
            </Card>
          ))}
        </ul>
      )}
      {total > limit && (
        <Button
          type="button"
          variant="outline"
          className="self-center"
          onClick={() => setMore({ key: filterKey, n: limit + PAGE })}
        >
          {t.showMore(Math.min(PAGE, total - limit))}
        </Button>
      )}
      {target && week && (
        <PlanSheet recipe={target} week={week} dishes={dishes} onClose={() => setTarget(null)} />
      )}
      {suggest !== undefined && <SuggestSheet recipe={suggest} onClose={() => setSuggest(undefined)} />}
    </>
  );
}

function RecipeCard({
  recipe: r,
  canPlan,
  canEdit,
  open,
  onPlan,
  onSuggest,
}: {
  recipe: DiscoverRecipe;
  canPlan: boolean;
  canEdit: boolean;
  open: boolean;
  onPlan: () => void;
  onSuggest: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const [removing, startRemove] = useTransition();
  const { run, pending } = useMenuAction();
  // Quantités et étapes chargées seulement à l'ouverture : pour tout le catalogue, elles pesaient plus que le reste.
  const [expanded, setExpanded] = useState(open);
  const [details, setDetails] = useState<RecipeDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    recipeDetailsAction(r.id).then(
      (res) => (res.ok ? setDetails(res.data) : setError(res.error)),
      (e: unknown) => {
        setError(t.detailsError);
        if (!isNetworkError(e)) throw e;
      },
    );
  }, [r.id]);
  useEffect(() => {
    if (expanded) load();
  }, [expanded, load]);
  const remove = () => {
    if (!window.confirm(r.inWeek ? t.confirmRemoveInWeek : t.confirmRemove)) return;
    startRemove(async () => {
      const res = await deleteImportedRecipe(r.id);
      toast(res.ok ? res.data.message : res.error);
      if (res.ok) router.refresh();
    });
  };
  return (
    <li
      className={`card flex flex-col gap-3 ${r.excluded ? "tone-peach" : ""}`}
      data-testid={`recipe-${r.id}`}
    >
      {r.photo && (
        <RecipeImage
          photo={{ ...r.photo, alt: r.name }}
          sizes="(min-width: 900px) 45vw, 100vw"
          decorative
          className={`card-photo aspect-[16/10] ${r.excluded ? "opacity-60 grayscale" : ""}`}
        />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <span className="t-kicker">{t.kinds[r.kind]}</span>
        {r.seasonal && <span className="pill tone-green">{t.inSeason}</span>}
        {r.freezes && <span className="pill tone-blue">{t.freezes}</span>}
        {r.favorite && <span className="pill tone-banane">{t.favorite}</span>}
        {r.cooked && <span className="pill">{t.doneTimes(r.cooked.times)}</span>}
        {r.imported && <span className="pill tone-violet">{t.mine}</span>}
      </div>
      <h2 className="t-3">
        <Flag flag={r.flag} />
        {r.name}
      </h2>
      {r.description && <p className="t-small muted">{r.description}</p>}
      {!r.macrosUnknown && <p className="t-small mono font-bold">{t.macros(r.kcal, r.protein)}</p>}
      {r.source && (
        <p className="t-small muted" data-testid="recipe-source">
          {r.source.name && r.source.url ? (
            <a href={r.source.url} target="_blank" rel="noopener noreferrer nofollow" className="lnk">
              {t.source(r.source.name)}
            </a>
          ) : (
            t.manualSource
          )}
        </p>
      )}
      {canEdit && (
        <FeedbackChips
          name={r.name}
          feedback={r.feedback}
          pending={pending}
          title={r.cooked ? fr.menuScreen.feedbackTitle : t.rateTitle}
          small
          onFeedback={(a) =>
            run(
              () => feedbackAction(null, r.id, a),
              () => router.refresh(),
            )
          }
        />
      )}
      {r.excluded && (
        <p className="callout tone-warning text-sm font-bold" data-testid="excluded">
          {t.excluded(r.reasons.join(", ") || t.notYourDiet)}
        </p>
      )}
      <details open={open || undefined} onToggle={(e) => e.currentTarget.open && setExpanded(true)}>
        <summary className="t-ui min-h-11 cursor-pointer content-center">{t.details}</summary>
        {error ? (
          <div className="flex flex-col items-start gap-2 pt-2">
            <FormMessage tone="error">{error}</FormMessage>
            <Button type="button" variant="outline" size="sm" onClick={load}>
              {fr.common.retry}
            </Button>
          </div>
        ) : (
          expanded && !details && <p className="t-small muted pt-2">{fr.sheets.loading}</p>
        )}
        {details && (
          <div className="flex flex-col gap-2 pt-2">
            <h3 className="t-label">{t.ingredientsFor4}</h3>
            <ul className="list-disc pl-4 text-sm">
              {details.ingredients.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
            <h3 className="t-label">{fr.menuScreen.steps}</h3>
            <ol className="list-decimal pl-4 text-sm">
              {details.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
            {details.allergens.length > 0 && (
              <p className="t-small muted">{t.allergens(details.allergens.join(", "))}</p>
            )}
            {details.unverifiedAllergens.length > 0 && (
              <p className="callout tone-warning text-sm font-bold">
                {t.unverifiedAllergens(details.unverifiedAllergens.join(", "))}
              </p>
            )}
            {!r.imported && (
              <Button type="button" variant="ghost" size="sm" className="self-start" onClick={onSuggest}>
                {fr.suggest.editButton}
              </Button>
            )}
          </div>
        )}
      </details>
      <div className="flex flex-wrap gap-2">
        {canPlan && !r.excluded && (
          <Button type="button" variant="secondary" size="sm" onClick={onPlan}>
            {t.plan}
          </Button>
        )}
        {canEdit && FEATURES.recipeImport && r.imported && (
          <>
            <Link
              href={`/decouvrir/import?edit=${r.id}`}
              className={buttonClass({ variant: "outline", size: "sm" })}
            >
              {t.edit}
            </Link>
            <button type="button" disabled={removing} onClick={remove} className="btn btn--danger btn--sm">
              {t.remove}
            </button>
          </>
        )}
      </div>
    </li>
  );
}

/** « Mettre au menu » : un créneau du week-end, ou le goûter de la semaine. */
function PlanSheet({
  recipe,
  week,
  dishes,
  onClose,
}: {
  recipe: DiscoverRecipe;
  week: { id: string; start: string };
  dishes: PlannedDish[];
  onClose: () => void;
}) {
  // « slot:6-lunch » (créneau du week-end) ou « dish:main:2 » (plat de la semaine à remplacer).
  const [pick, setPick] = useState<string | null>(null);
  const { run, pending } = useMenuAction();
  const slots = ["6-lunch", "6-dinner", "7-lunch", "7-dinner"];
  const replaceable = dishes.filter((d) => d.kind === recipe.kind && d.id !== recipe.id);
  const confirm = () => {
    if (!pick) return;
    const [type, a, b] = pick.split(":") as [string, string, string?];
    if (type === "slot") return run(() => setWeekendAction(week.id, a, recipe.id), onClose);
    return run(() => replaceDishAction(week.id, a as PlannedDish["kind"], Number(b), recipe.id), onClose);
  };
  return (
    <Sheet open onClose={onClose} title={t.planTitle(recipe.short)}>
      <p className="muted">{fr.menu.weekOf(formatShort(week.start))}</p>
      {recipe.kind === "cake" ? (
        <Button
          type="button"
          disabled={pending}
          onClick={() => run(() => setCakeAction(week.id, recipe.id), onClose)}
        >
          {t.asCake}
        </Button>
      ) : (
        <>
          <fieldset className="flex flex-col gap-2">
            <legend className="field-label mb-1">{t.chooseSlot}</legend>
            {slots.map((k) => {
              const [d, m] = k.split("-") as [string, "lunch" | "dinner"];
              return (
                <label
                  key={k}
                  className={`nb-sm flex min-h-12 cursor-pointer items-center gap-3 px-4 ${pick === `slot:${k}` ? "tone-violet" : ""}`}
                >
                  <input
                    type="radio"
                    name="slot"
                    checked={pick === `slot:${k}`}
                    onChange={() => setPick(`slot:${k}`)}
                    className="size-5 accent-[var(--ink)]"
                  />
                  <span className="t-ui first-letter:uppercase">
                    {fr.days[Number(d) - 1]} {fr.meals[m].toLowerCase()}
                  </span>
                </label>
              );
            })}
          </fieldset>
          <fieldset className="flex flex-col gap-2">
            <legend className="field-label mb-1">{t.replaceTitle}</legend>
            {replaceable.length === 0 && <p className="t-small muted">{t.replaceNone}</p>}
            {replaceable.map((d) => {
              const v = `dish:${d.kind}:${d.index}`;
              return (
                <label
                  key={v}
                  className={`nb-sm flex min-h-12 cursor-pointer items-center gap-3 px-4 ${pick === v ? "tone-violet" : ""}`}
                >
                  <input
                    type="radio"
                    name="slot"
                    checked={pick === v}
                    onChange={() => setPick(v)}
                    className="size-5 accent-[var(--ink)]"
                  />
                  <span className="t-ui">
                    {d.name}
                    {d.when && <span className="t-small muted"> · {d.when}</span>}
                  </span>
                </label>
              );
            })}
          </fieldset>
          <p className="t-small muted">{t.weekendOnly}</p>
          <Button type="button" disabled={!pick || pending} onClick={confirm}>
            {t.confirmPlan}
          </Button>
        </>
      )}
    </Sheet>
  );
}
