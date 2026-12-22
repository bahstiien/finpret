"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { isStaleAction } from "@/components/ui/NewVersionGuard";
import { FEATURES } from "@/lib/features";
import { isNetworkError } from "@/lib/network-error";
import { applyCommand, enqueue, loadQueue, saveQueue } from "@/lib/session-queue";
import { useHouseholdEvents } from "@/lib/use-household-events";
import { recordWeekEvent } from "@/server/actions/events";
import {
  readSessionRow,
  runSessionCommand,
  type SessionCommand,
  startSessionAction,
} from "@/server/actions/session-sync";

/** État partagé de la session (§8.5) : étape, tâches cochées, minuteurs, synchronisés entre appareils. */

export type Timer = {
  id: string;
  label: string;
  minutes: number;
  step: number;
  endsAt: string;
  doneAt?: string;
};
export type SessionRow = {
  week_id: string;
  started_at: string | null;
  current_step: number;
  tasks_done: { sig?: string; done?: Record<string, boolean> };
  timers: Timer[];
  updated_at?: string;
};

type Ctx = {
  row: SessionRow | null;
  canEdit: boolean;
  sound: boolean;
  vibration: boolean;
  start: () => Promise<void>;
  setStep: (step: number) => Promise<void>;
  setTask: (key: string, done: boolean) => Promise<void>;
  startTimer: (label: string, minutes: number, step: number) => Promise<void>;
  timerAction: (id: string, action: "snooze" | "done") => Promise<void>;
};

const SessionContext = createContext<Ctx | null>(null);
export const useSession = () => useContext(SessionContext);

export function SessionProvider({
  householdId,
  weekId,
  initial,
  canEdit,
  sound,
  vibration,
  children,
}: {
  householdId: string;
  /** Semaine de la session (préparée, sinon en cours), même si son état n'existe pas encore. */
  weekId: string | null;
  initial: SessionRow | null;
  canEdit: boolean;
  sound: boolean;
  vibration: boolean;
  children: React.ReactNode;
}) {
  const [row, setRow] = useState<SessionRow | null>(initial);
  // Envoi en cours : les états reçus entre-temps sont plus anciens que l'état affiché.
  const sending = useRef<Promise<void> | null>(null);
  // N'applique un état reçu du serveur (relecture ou rendu de la page) que s'il est au moins aussi récent que l'état
  // connu : le rendu qui suit « Commencer ma session » peut arriver après les premières coches. Les gestes pas encore
  // enregistrés y sont toujours remis.
  const accept = useCallback((next: SessionRow | null) => {
    // Lus tout de suite : React peut appliquer la mise à jour après le début d'un envoi.
    const busy = !!sending.current;
    const merged = next && loadQueue(next.week_id).reduce(applyCommand, next);
    setRow((cur) => {
      if (!cur || !merged || cur.week_id !== merged.week_id) return merged;
      if (busy) return cur;
      return !cur.updated_at || !merged.updated_at || merged.updated_at >= cur.updated_at ? merged : cur;
    });
  }, []);

  useEffect(() => accept(initial), [initial, accept]);

  const reload = useCallback(async () => {
    if (!weekId) return;
    const data = await readSessionRow(weekId).catch(() => null);
    if (data) accept(data);
  }, [weekId, accept]);

  // Envoie les gestes en attente dans l'ordre, puis relit une seule fois. Faute de réseau, tout reste en file ;
  // une commande refusée par le serveur en sort (la relecture rétablit alors l'état).
  const flush = useCallback(async () => {
    if (!weekId) return;
    if (sending.current) return sending.current;
    const drain = async () => {
      for (let command = loadQueue(weekId)[0]; command; command = loadQueue(weekId)[0]) {
        try {
          await runSessionCommand(command);
        } catch (e) {
          // Nouvelle version déployée : gardée aussi, `NewVersionGuard` propose de recharger.
          if (isStaleAction(e)) return reportError(e);
          if (isNetworkError(e)) return;
        }
        const sent = JSON.stringify(command);
        saveQueue(weekId, loadQueue(weekId).filter((c) => JSON.stringify(c) !== sent));
      }
    };
    sending.current = drain().finally(() => (sending.current = null));
    await sending.current;
    await reload();
  }, [weekId, reload]);

  // Gestes restés en attente : à l'ouverture, au retour du réseau, puis toutes les 15 s (serveur injoignable alors que
  // le téléphone se croit en ligne). Au retour sur l'onglet, l'état est aussi relu.
  useEffect(() => {
    if (!weekId) return;
    const retry = () => {
      if (loadQueue(weekId).length) void flush();
    };
    const onFocus = () => void flush();
    retry();
    const timer = setInterval(retry, 15_000);
    window.addEventListener("online", retry);
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", retry);
      window.removeEventListener("focus", onFocus);
    };
  }, [weekId, flush]);

  // La synchronisation en direct entre appareils est REPORTÉE (SPEC_JANVIER) : sans elle, l'état reste relu au retour
  // sur l'onglet.
  useHouseholdEvents(
    FEATURES.sharedSession && weekId ? householdId : null,
    (change) => {
      if (change.table === "sessions" && change.weekId === weekId && !sending.current) void reload();
    },
    () => void flush(),
  );

  /** Affiche le geste tout de suite, le garde dans le téléphone et l'envoie. */
  const send = (command: SessionCommand) => {
    saveQueue(weekId!, enqueue(loadQueue(weekId!), command));
    setRow((r) => (r ? applyCommand(r, command) : r));
    return flush();
  };
  const inMinutes = (minutes: number, from = Date.now()) => new Date(from + minutes * 60_000).toISOString();

  const value: Ctx = {
    row,
    canEdit,
    sound,
    vibration,
    start: async () => {
      // Lancement : fige aussi la semaine (menu, portions, étapes) côté serveur.
      await startSessionAction(weekId!).catch(() => {});
      await reload();
      void recordWeekEvent("session_started", weekId!);
    },
    setStep: (step) => send({ fn: "session_set_step", args: { p_week: weekId!, p_step: step } }),
    setTask: (key, done) =>
      send({ fn: "session_set_task", args: { p_week: weekId!, p_key: key, p_done: done } }),
    startTimer: (label, minutes, step) =>
      send({
        fn: "session_start_timer",
        args: {
          p_week: weekId!,
          p_id: crypto.randomUUID(),
          p_label: label,
          p_minutes: minutes,
          p_step: step,
          // Heure de fin prise au geste : un minuteur lancé sans réseau n'est pas décalé à l'envoi.
          p_ends_at: inMinutes(minutes),
        },
      }),
    timerAction: (id, action) => {
      const endsAt = row?.timers.find((x) => x.id === id)?.endsAt;
      return send({
        fn: "session_timer",
        args: {
          p_week: weekId!,
          p_id: id,
          p_action: action,
          ...(action === "snooze" && {
            p_ends_at: inMinutes(5, Math.max(Date.now(), endsAt ? Date.parse(endsAt) : 0)),
          }),
        },
      });
    },
  };

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
