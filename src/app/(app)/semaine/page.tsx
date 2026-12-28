import type { Metadata } from "next";
import { type CanteenEntry, type MenuMode, MenuScreen } from "@/components/menu/MenuScreen";
import { canteenCourses, canteenDays, duplicateGroups, withoutMeat } from "@/engine/canteen";
import { picnicKeys } from "@/engine/school-notes";
import { isRemoved, slotMap } from "@/engine/week";
import { NoWeek } from "@/components/menu/NoWeek";
import { ChecklistCard, type ChecklistCardData } from "@/components/getting-started/ChecklistCard";
import { TrialLine } from "@/components/billing/TrialLine";
import { TipBubble } from "@/components/getting-started/TipBubble";
import { PrepTile, type PrepData } from "@/components/getting-started/PrepTile";
import { STEPS, type StepKey } from "@/engine/getting-started";
import type { SessionLevel } from "@/engine/types";
import { effectiveLevel, endTime, packaging, prepTile } from "@/engine/first-session";
import { dur } from "@/engine/format";
import { fr } from "@/i18n/fr";
import { FEATURES } from "@/lib/features";
import { addDays, formatLong, timeIn } from "@/lib/dates";
import { loadHouseholdContext, portionModelFor } from "@/server/household-context";
import { buildMenuView, canPrepareNext } from "@/server/menu-view";
import { householdCan, loadOffer, swapsUsed } from "@/server/entitlements-load";
import { can, FREE_SWAPS_PER_WEEK } from "@/server/entitlements";
import {
  firstSessionInfo,
  isFirstSessionFor,
  syncChecklist,
  tipForTab,
  tipsSeen,
} from "@/server/getting-started";
import { schoolMenusFor } from "@/server/school-canteen";
import { loadSchoolItems } from "@/server/school-notes";
import { getProfile, getUser, requireHousehold, withSession } from "@/server/session";
import { currentAndNext, engineEnvFor, summarize } from "@/server/weeks";

export const metadata: Metadata = { title: fr.nav.menu };

/**
 * Onglet Menu (§8.1). `?week=next` affiche la semaine suivante déjà préparée ; `?vue=organiser` ouvre la grille et
 * les plats, `?vue=semaine` le carrousel du jour (par défaut : le carrousel quand la semaine a commencé).
 */
export default async function MenuPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string; prep?: string; vue?: string }>;
}) {
  const { user: authUser, household } = await requireHousehold("/semaine");
  const [ctx, profile, user, params] = await Promise.all([
    loadHouseholdContext(household.id),
    getProfile(),
    getUser(),
    searchParams,
  ]);
  const canEdit = household.role !== "viewer";
  const { today, current, next, nextStart } = currentAndNext(ctx);
  const showNext = params.week === "next" && next;
  const row = showNext ? next : (current ?? next);
  const hour = Number(timeIn(ctx.timezone).slice(0, 2));
  const header = {
    date: formatLong(today),
    greeting: hour >= 18 ? fr.menuScreen.evening : fr.menuScreen.morning,
    // TODO(spec) §16 Q2 : prénom du membre lié au compte, sinon celui du profil.
    name:
      ctx.members.find((m) => m.userId === user?.id)?.name ??
      profile?.display_name ??
      user?.email?.split("@")[0] ??
      "",
  };
  // Cantine et mots de l'école : ce qui concerne les enfants du foyer.
  const kids = ctx.members.filter((m) => m.kind === "child" && !m.archived);
  // Mots de l'école (spec-papiers-ecole.md §2.1) : rien n'apparaît sans enfant.
  const hasSchool = FEATURES.schoolPapers && kids.length > 0;
  if (!row) return <NoWeek header={header} canEdit={canEdit} start={nextStart} school={hasSchool} />;

  // Chargements indépendants les uns des autres : en parallèle plutôt qu'à la file.
  // Offre : cantine gratuite pour un foyer rattaché à une association (D12), payante sinon.
  // Prise en main (SPEC_PRISE_EN_MAIN §4.1, §4.2) : checklist du foyer et bulle de l'onglet, décidées côté serveur.
  const [env, first, canCanteen, canAlert, checklist, tip, schoolItems] = await Promise.all([
    engineEnvFor(ctx),
    firstSessionInfo(household.id),
    householdCan(household.id, "canteen"),
    householdCan(household.id, "canteen.alert"),
    syncChecklist(household.id, { isAdmin: household.role === "admin" }),
    tipForTab("menu", { userId: authUser.id, householdId: household.id, timezone: ctx.timezone }),
    hasSchool
      ? withSession((db) =>
          loadSchoolItems(db, household.id, { from: row.start_date, to: addDays(row.start_date, 6) }),
        )
      : [],
  ]);
  const pm = portionModelFor(ctx, row.start_date);
  const view = buildMenuView(ctx, env, row, pm, today);
  // Première session du foyer : niveau « débutant » par défaut (SPEC_PRISE_EN_MAIN §4.4.3).
  const level = effectiveLevel({
    firstSession: isFirstSessionFor(first, row.id),
    override: first.override,
    setting: ctx.settings.session.level,
  });
  const summary = await summarize(ctx, row.plan, env, level);
  const active = ctx.members.filter((m) => !m.archived);
  const shortcuts = {
    family: {
      a: active.filter((m) => m.kind === "adult").length,
      c: active.filter((m) => m.kind === "child").length,
    },
    adults: { a: active.filter((m) => m.kind === "adult").length, c: 0 },
  };
  const isCurrent = row === current;

  // Cantine (§13) : menus validés des enfants les jours de cantine, et alerte doublon avec le dîner.
  const canteen: Record<string, CanteenEntry[]> = {};
  if (kids.length && canCanteen) {
    const dates = Array.from({ length: 5 }, (_, i) => addDays(row.start_date, i));
    const slots = slotMap(env, row.plan);
    const dinnerOf = (date: string) => {
      const day = dates.indexOf(date) + 1;
      return isRemoved(row.plan, day, "dinner") ? null : (slots[`${day}-dinner`]?.r ?? null);
    };
    // Un jour de pique-nique, pas de cantine pour cet enfant, ni d'alerte doublon (mots de l'école, §6).
    const picnics = picnicKeys(schoolItems);
    // Enfant « sans viande » : seul le plat sans viande compte, à l'affichage comme pour l'alerte.
    const lunchOf = (memberId: string, text: string) =>
      ctx.settings.canteen.noMeat.includes(memberId) ? withoutMeat(text) : text;
    // Menus publiés par l'association pour l'école de l'enfant : prioritaires sur la saisie du foyer.
    const school = await schoolMenusFor(kids, dates);
    const covered = new Set(school.map((m) => `${m.memberId}:${m.date}`));
    for (const m of school) {
      if (picnics.has(`${m.memberId}:${m.date}`)) continue;
      const text = lunchOf(m.memberId, m.text);
      (canteen[m.date] ??= []).push({
        name: m.name,
        text,
        courses: canteenCourses(text),
        note: m.note,
        edited: m.edited,
        duplicates:
          canAlert && ctx.settings.canteen.alert ? duplicateGroups(env.lib, text, dinnerOf(m.date)) : [],
      });
    }
    const menus = FEATURES.householdCanteen
      ? await withSession((db) =>
          db
            .selectFrom("canteen_menus")
            .select(["member_id", "date", "text"])
            .where("validated", "=", true)
            .where(
              "member_id",
              "in",
              kids.map((k) => k.id),
            )
            .where("date", "in", dates)
            .execute(),
        )
      : [];
    for (const m of menus) {
      const kid = kids.find((k) => k.id === m.member_id)!;
      if (covered.has(`${kid.id}:${m.date}`) || picnics.has(`${kid.id}:${m.date}`)) continue;
      const day = dates.indexOf(m.date) + 1;
      if (!canteenDays(kid, ctx.presence, row.start_date, ctx.alternatingFrom).includes(day)) continue;
      const text = lunchOf(kid.id, m.text);
      (canteen[m.date] ??= []).push({
        name: kid.name,
        text,
        courses: canteenCourses(text),
        duplicates:
          canAlert && ctx.settings.canteen.alert ? duplicateGroups(env.lib, text, dinnerOf(m.date)) : [],
      });
    }
  }

  // Tile « Demain, ta première session » et Sheet de préparation (§4.4.1, §4.4.2).
  const sessionWeek = next ?? current;
  const tileState = first.active
    ? prepTile({
        today,
        sessionDay: ctx.settings.session.day,
        hasWeek: !!sessionWeek,
        started: first.started,
        done: false,
      })
    : null;
  let prep: PrepData | null = null;
  if (tileState && sessionWeek) {
    const sessionPm = portionModelFor(ctx, sessionWeek.start_date);
    const pack = packaging(env, sessionWeek.plan, sessionPm);
    const weekId = sessionWeek.id;
    const timingFor = async (l: SessionLevel) => {
      const { sessionMinutes } = await summarize(ctx, sessionWeek.plan, env, l);
      return { duration: dur(sessionMinutes), end: endTime(ctx.settings.session.time, sessionMinutes) };
    };
    const [all, seen, beginner, confident] = await Promise.all([
      withSession((db) =>
        db.selectFrom("shopping_items").select("checked").where("week_id", "=", weekId).execute(),
      ),
      tipsSeen(authUser.id),
      timingFor("beginner"),
      timingFor("confident"),
    ]);
    prep = {
      state: tileState,
      today,
      boxes: pack.boxes.map((b) => ({ portions: b.portions, label: b.label, box: b.box })),
      fridge: pack.fridge,
      freezer: pack.freezer,
      shopping: { checked: all.filter((i) => i.checked).length, total: all.length },
      timing: { beginner, confident },
      level,
      isAdmin: household.role === "admin",
      tileDismissed: seen.includes(`prep_tile:${today}`),
      initialOpen: params.prep === "1",
    };
  }
  const checklistData: ChecklistCardData | null =
    checklist && !checklist.dismissed && checklist.state.mode !== "hidden"
      ? {
          mode: checklist.state.mode,
          done: Object.fromEntries(STEPS.map((k) => [k, checklist.state.steps[k].done])) as Record<
            StepKey,
            boolean
          >,
          doneCount: checklist.state.doneCount,
          total: checklist.state.total,
          next: checklist.state.next,
          autoCollapsed: checklist.state.autoCollapsed,
          isAdmin: checklist.isAdmin,
          sessionStarted: checklist.state.steps.start_session.done,
          prepareNextStart: isCurrent && !next ? nextStart : null,
          reviewing: !view.validated && view.todayIndex < 1,
        }
      : null;
  // Une seule carte d'action : la Tile de la veille, sinon la checklist, sinon le bandeau de session.
  // La Tile reste montée même masquée : elle porte la Sheet ouverte par `?prep=1`.
  const tileVisible = !!prep && !prep.tileDismissed;
  // Changements gratuits restants (offre gratuite) ; null : illimités.
  const [offer, used] =
    canEdit && !row.frozen
      ? await Promise.all([loadOffer(household.id), swapsUsed(household.id, row.id)])
      : [null, 0];
  const swapsLeft =
    offer && !can(offer, "menu.swap", { used: FREE_SWAPS_PER_WEEK })
      ? Math.max(0, FREE_SWAPS_PER_WEEK - used)
      : null;
  const initialMode: MenuMode =
    params.vue === "organiser"
      ? "prep"
      : params.vue === "semaine" || (view.todayIndex >= 1 && view.todayIndex <= 7)
        ? "eat"
        : "prep";
  return (
    <>
      <TrialLine householdId={household.id} timezone={ctx.timezone} />
      <MenuScreen
        key={`${row.id}:${params.vue ?? ""}`}
        header={header}
        view={view}
        canEdit={canEdit}
        sessionMinutes={row.frozen?.total ?? summary.sessionMinutes}
        sessionDay={fr.days[(ctx.settings.session.day + 6) % 7]!}
        frozen={!!row.frozen}
        shortcuts={shortcuts}
        childFactor={pm.childFactor}
        canteen={canteen}
        school={
          hasSchool
            ? {
                items: schoolItems,
                kids: kids.map(({ id, name }) => ({ id, name })),
                today,
                cakeOn: ctx.settings.menu.cake.enabled,
              }
            : null
        }
        initialMode={initialMode}
        swapsLeft={swapsLeft}
        // Checklist réduite d'office (foyer de plus de 21 jours) : le bandeau de session reste visible.
        hideBanner={tileVisible || (!!checklistData && !checklistData.autoCollapsed)}
        guide={checklistData && !tileVisible && <ChecklistCard key="checklist" data={checklistData} />}
        topSlot={prep && <PrepTile key="prep" data={prep} />}
        dayTip={tip && <TipBubble key="tip" tip={tip} />}
        weeks={{
          isCurrent,
          hasNext: !!next && isCurrent,
          hasCurrent: !!current && !isCurrent,
          nextStart,
          canPrepareNext: isCurrent && !next && canPrepareNext(today),
        }}
      />
    </>
  );
}
