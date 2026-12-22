// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SessionProvider, type SessionRow, useSession } from "./SessionProvider";

const server = vi.hoisted(() => ({ read: vi.fn(), run: vi.fn() }));
vi.mock("@/server/actions/session-sync", () => ({
  readSessionRow: server.read,
  runSessionCommand: server.run,
  startSessionAction: vi.fn(),
}));
vi.mock("@/server/actions/events", () => ({ recordWeekEvent: vi.fn() }));
vi.mock("@/lib/use-household-events", () => ({ useHouseholdEvents: vi.fn() }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const row = (at: number, patch: Partial<SessionRow> = {}): SessionRow => ({
  week_id: "w1",
  started_at: "2026-12-22T10:00:00+00:00",
  current_step: 0,
  tasks_done: { sig: "s", done: {} },
  timers: [],
  updated_at: `2026-12-22T10:00:0${at}.000000+00:00`,
  ...patch,
});

let root: Root;
let session: NonNullable<ReturnType<typeof useSession>>;
function Probe() {
  session = useSession()!;
  return null;
}
const render = (initial: SessionRow | null, weekId = "w1") =>
  act(async () =>
    root.render(
      <SessionProvider householdId="h" weekId={weekId} initial={initial} canEdit sound={false} vibration={false}>
        <Probe />
      </SessionProvider>,
    ),
  );

beforeEach(() => {
  server.run.mockResolvedValue(undefined);
  root = createRoot(document.createElement("div"));
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.resetAllMocks();
  localStorage.clear();
});

// Le rendu serveur qui suit « Commencer ma session » arrive après les premières coches : il a été lu avant elles.
test("un rendu serveur en retard n'efface ni les coches ni l'étape enregistrées", async () => {
  await render(row(1));
  const saved = row(3, { current_step: 1, tasks_done: { sig: "s", done: { "0-0": true, "1-0": true } } });
  server.read.mockResolvedValue(saved);
  await act(async () => session.setTask("1-0", true));
  await render(row(2));
  expect(session.row).toEqual(saved);
});

test("un rendu serveur reçu pendant l'enregistrement d'une coche ne la décoche pas", async () => {
  await render(row(1));
  let finish = () => {};
  server.run.mockReturnValue(new Promise<void>((r) => (finish = r)));
  server.read.mockResolvedValue(row(3, { tasks_done: { done: { "0-0": true } } }));
  let write = Promise.resolve();
  await act(async () => void (write = session.setTask("0-0", true)));
  await render(row(2));
  expect(session.row?.tasks_done.done).toEqual({ "0-0": true });
  await act(async () => {
    finish();
    await write;
  });
  expect(session.row?.updated_at).toBe(row(3).updated_at);
});

test("un rendu serveur plus récent, ou d'une autre semaine, est appliqué", async () => {
  await render(row(5));
  const reset = row(6, { tasks_done: { sig: "s2", done: {} } });
  await render(reset);
  expect(session.row).toEqual(reset);
  const other = row(1, { week_id: "w2" });
  await render(other, "w2");
  expect(session.row).toEqual(other);
  await render(null, "w3");
  expect(session.row).toBeNull();
});

/** Coche, étape et minuteur faits téléphone hors réseau. */
async function gestesHorsReseau() {
  server.run.mockRejectedValue(new TypeError("Failed to fetch"));
  server.read.mockRejectedValue(new TypeError("Failed to fetch"));
  await render(row(1));
  await act(async () => session.setTask("0-0", true));
  await act(async () => session.setStep(1));
  await act(async () => session.startTimer("Riz", 12, 1));
}
const gestes = () => ({
  done: session.row?.tasks_done.done,
  step: session.row?.current_step,
  timers: session.row?.timers.map((t) => t.label),
});
const attendus = { done: { "0-0": true }, step: 1, timers: ["Riz"] };

test("gestes hors réseau : affichés, gardés après rechargement, envoyés dans l'ordre au retour", async () => {
  await gestesHorsReseau();
  expect(gestes()).toEqual(attendus);
  const endsAt = session.row!.timers[0]!.endsAt;

  // Rechargement : le rendu du serveur n'a rien reçu.
  await act(async () => root.unmount());
  root = createRoot(document.createElement("div"));
  await render(row(1));
  expect(gestes()).toEqual(attendus);

  server.run.mockReset().mockResolvedValue(undefined);
  server.read.mockResolvedValue(row(2, { current_step: 1, tasks_done: { done: { "0-0": true } } }));
  await act(async () => void window.dispatchEvent(new Event("online")));
  expect(server.run.mock.calls.map(([c]) => c.fn)).toEqual([
    "session_set_task",
    "session_set_step",
    "session_start_timer",
  ]);
  expect(server.run.mock.calls[2]![0].args.p_ends_at).toBe(endsAt);
  expect(localStorage.length).toBe(0);
});

test("retour sur l'app sans réseau : la relecture garde les gestes en attente", async () => {
  await gestesHorsReseau();
  server.read.mockResolvedValue(row(2));
  await act(async () => void window.dispatchEvent(new Event("focus")));
  expect(gestes()).toEqual(attendus);
});

test("une commande refusée par le serveur n'est pas rejouée", async () => {
  await render(row(1));
  server.run.mockRejectedValue(new Error("An error occurred in the Server Components render."));
  server.read.mockResolvedValue(row(1));
  await act(async () => session.setTask("0-0", true));
  expect(session.row?.tasks_done.done).toEqual({});
  await act(async () => void window.dispatchEvent(new Event("online")));
  expect(server.run).toHaveBeenCalledTimes(1);
});
