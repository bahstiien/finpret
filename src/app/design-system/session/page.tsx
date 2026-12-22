import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SessionProvider, type SessionRow } from "@/components/session/SessionProvider";
import { SessionScreen } from "@/components/session/SessionScreen";
import { TimerBar } from "@/components/session/TimerBar";
import { AppFrame } from "@/components/ui/AppFrame";
import { ToastProvider } from "@/components/ui/Toast";
import { libraryFromSeed } from "@/engine/catalog/library";
import { rawSeed } from "@/engine/catalog/seed-files";
import { validateSeed } from "@/engine/catalog/validate";
import { generateWeek } from "@/engine/compose";
import { createEnv } from "@/engine/env";
import { legacyPortions } from "@/engine/portions";
import { totals } from "@/engine/quantities";
import { seededRandom } from "@/engine/random";
import { buildSession } from "@/engine/session";
import { DEFAULT_EQUIPMENT, DEFAULT_MENU_SETTINGS } from "@/engine/types";

export const metadata: Metadata = { title: "Session (démo)", robots: { index: false } };

const WEEK = "00000000-0000-4000-8000-000000000001";

/**
 * Démo de l'écran de session en cours (développement seulement) : vraie semaine générée par le moteur, état de
 * session simulé. `?step=n` choisit l'étape courante.
 */
export default async function SessionDemo({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const lib = libraryFromSeed(validateSeed(rawSeed).seed!);
  const env = createEnv({ lib, pantry: {}, ratings: {}, random: seededRandom(1) });
  const result = generateWeek({
    env,
    settings: DEFAULT_MENU_SETTINGS,
    start: "2026-11-30",
    previous: null,
    bank: [],
    history: [[]],
  });
  if (!result.ok) notFound();
  const pm = legacyPortions();
  const { steps, total } = buildSession({
    env,
    week: result.week,
    pm,
    pantry: {},
    totals: totals(env, result.week, pm, true),
    equipment: DEFAULT_EQUIPMENT,
  });

  const index = Math.min(Number((await searchParams).step ?? 8), steps.length - 1);
  const now = Date.now();
  const startedAt = now - steps[index]!.start * 60_000;
  // Minuteurs lancés sur les étapes déjà passées qui en ont un : le plus ancien est prêt, les autres tournent.
  const timers = steps
    .map((s, k) => ({ s, k }))
    .filter(({ s, k }) => k < index && s.timer)
    .slice(-2)
    .map(({ s, k }, n) => ({
      id: `demo-${k}`,
      label: [s.name, s.action, s.where.toLowerCase()].filter(Boolean).join(" · "),
      minutes: s.timer!.minutes,
      step: k,
      endsAt: new Date(n === 0 ? now - 30_000 : startedAt + (s.start + s.timer!.minutes) * 60_000).toISOString(),
    }));
  const row: SessionRow = {
    week_id: WEEK,
    started_at: new Date(startedAt).toISOString(),
    current_step: index,
    tasks_done: { done: {} },
    timers,
  };

  return (
    <ToastProvider>
      <SessionProvider householdId="demo" weekId={WEEK} initial={row} canEdit sound={false} vibration={false}>
        <AppFrame shoppingLeft={12} userName="Démo" top={<TimerBar />}>
          <SessionScreen
            weekId={WEEK}
            weekLabel="Semaine du 30 nov."
            steps={steps}
            plannedDate="dimanche 10 janvier"
            unchecked={0}
            total={total}
            plannedTime="14:00"
            maxMinutes={180}
            doublesToBank={false}
            pantryToUpdate={false}
          />
        </AppFrame>
      </SessionProvider>
    </ToastProvider>
  );
}
