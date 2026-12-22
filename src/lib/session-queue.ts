/**
 * Gestes de la session de cuisine pas encore enregistrés (coches, étape, minuteurs), gardés dans le téléphone par
 * semaine et renvoyés dans l'ordre. Chaque commande donne des valeurs absolues : la rejouer ne change rien de plus.
 */
import type { SessionRow } from "@/components/session/SessionProvider";
import type { SessionCommand } from "@/server/actions/session-sync";

/** Ce que la commande remplace : seule la dernière d'une même cible reste en file. */
function target(c: SessionCommand): string {
  switch (c.fn) {
    case "session_set_step":
      return c.fn;
    case "session_set_task":
      return `${c.fn}:${c.args.p_key}`;
    case "session_start_timer":
      return `${c.fn}:${c.args.p_step}`;
    case "session_timer":
      return `${c.fn}:${c.args.p_id}:${c.args.p_action}`;
  }
}

export const enqueue = (queue: readonly SessionCommand[], c: SessionCommand): SessionCommand[] => [
  ...queue.filter((q) => target(q) !== target(c)),
  c,
];

/** État affiché après la commande, avant que le serveur ne l'ait (mêmes règles que les fonctions SQL). */
export function applyCommand(row: SessionRow, c: SessionCommand): SessionRow {
  if (row.week_id !== c.args.p_week) return row;
  switch (c.fn) {
    case "session_set_step":
      return { ...row, current_step: c.args.p_step };
    case "session_set_task": {
      const done = { ...row.tasks_done.done };
      if (c.args.p_done) done[c.args.p_key] = true;
      else delete done[c.args.p_key];
      return { ...row, tasks_done: { ...row.tasks_done, done } };
    }
    case "session_start_timer": {
      const { p_id: id, p_label: label, p_minutes: minutes, p_step: step, p_ends_at: endsAt } = c.args;
      const others = row.timers.filter((t) => t.step !== step || t.doneAt);
      return { ...row, timers: [...others, { id, label, minutes, step, endsAt: endsAt! }] };
    }
    case "session_timer": {
      const { p_id, p_action, p_ends_at } = c.args;
      const patch = p_action === "snooze" ? { endsAt: p_ends_at! } : { doneAt: new Date().toISOString() };
      return { ...row, timers: row.timers.map((t) => (t.id === p_id ? { ...t, ...patch } : t)) };
    }
  }
}

const key = (weekId: string) => `session-queue:${weekId}`;
// Stockage indisponible (navigation privée) : la file reste en mémoire.
const memory = new Map<string, SessionCommand[]>();

export function loadQueue(weekId: string): SessionCommand[] {
  try {
    const raw = localStorage.getItem(key(weekId));
    return raw ? (JSON.parse(raw) as SessionCommand[]) : [];
  } catch {
    return memory.get(weekId) ?? [];
  }
}

export function saveQueue(weekId: string, queue: SessionCommand[]) {
  memory.set(weekId, queue);
  try {
    if (queue.length) localStorage.setItem(key(weekId), JSON.stringify(queue));
    else localStorage.removeItem(key(weekId));
  } catch {
    // Voir `memory`.
  }
}
