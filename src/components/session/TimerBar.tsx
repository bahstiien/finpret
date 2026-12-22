"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { fr } from "@/i18n/fr";
import { useSession } from "./SessionProvider";

const t = fr.session.timers;

export const mmss = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

// Contexte audio partagé : Safari iOS ne le laisse jouer que s'il a été créé ou repris pendant un geste de l'utilisateur.
let audio: AudioContext | null = null;

/** À appeler dans un clic (lancer un minuteur, +5 min) : débloque le son pour la sonnerie à venir. */
export function unlockAudio() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {
    // Audio indisponible : la pilule et la vibration suffisent.
  }
}

/** Sonnerie courte (Web Audio), répétée tant qu'un minuteur prêt n'est pas validé. */
function beep(ctx: AudioContext) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.value = 880;
  g.gain.setValueAtTime(0.0001, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
  o.connect(g).connect(ctx.destination);
  o.start();
  o.stop(ctx.currentTime + 0.5);
}

/**
 * Barre de minuteurs persistante sur tous les onglets (§8.5) : compte à rebours, pilule jaune quand c'est prêt,
 * +5 min et OK, sonnerie et vibration selon les réglages du foyer.
 */
export function TimerBar() {
  const session = useSession();
  // Horloge lue après le montage : le décompte du serveur ne correspondrait pas à celui du téléphone (hydratation).
  const [now, setNow] = useState<number | null>(null);
  const timers = (session?.row?.timers ?? []).filter((x) => !x.doneAt);

  useEffect(() => {
    if (!timers.length) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [timers.length]);

  const ready = now === null ? [] : timers.filter((x) => Date.parse(x.endsAt) <= now);
  useEffect(() => {
    if (!ready.length || !session) return;
    if (session.sound) {
      try {
        unlockAudio();
        if (audio) beep(audio);
      } catch {
        // Audio indisponible (navigateur sans interaction) : la pilule et la vibration suffisent.
      }
    }
    if (session.vibration) navigator.vibrate?.([300, 150, 300]);
    // Une sonnerie toutes les 5 s tant qu'un minuteur prêt attend.
  }, [ready.length, Math.floor((now ?? 0) / 5000), session]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!session || !timers.length) return null;
  return (
    <div
      role="region"
      aria-label={t.label}
      className="tone-dark sticky top-2 z-30 flex flex-wrap gap-1.5 border-[length:var(--bw)] border-line p-1.5 min-[900px]:gap-2.5 min-[900px]:p-2.5"
      data-testid="timer-bar"
    >
      {timers.map((x) => {
        const left = now === null ? null : (Date.parse(x.endsAt) - now) / 1000;
        const isReady = left !== null && left <= 0;
        // « Plat · action · appareil » : le plat (et « prêt ! ») en gras, le reste dessous, une ligne chacun ;
        // sur un téléphone bas, seule la première ligne reste.
        const [dish = x.label, ...more] = x.label.split(" · ");
        const rest = more.join(" · ");
        return (
          <div
            key={x.id}
            role={isReady ? "alert" : undefined}
            className={`nb-sm flex w-full min-w-0 items-center gap-2 py-1 pr-1 pl-3 min-[900px]:w-auto min-[900px]:flex-1 min-[900px]:basis-72 ${isReady ? "tone-banane" : "tone-surface"}`}
          >
            <Icon name={isReady ? "check" : "timer"} className="size-4 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="t-small block truncate font-bold">{isReady ? t.ready(dish) : dish}</span>
              {rest && (
                <span className="t-small block truncate max-[899px]:[@media(max-height:760px)]:hidden">
                  {rest}
                </span>
              )}
            </span>
            {left !== null && !isReady && <span className="mono shrink-0 font-bold">{mmss(left)}</span>}
            {session.canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    void session.timerAction(x.id, "snooze");
                  }}
                  className="btn btn--outline btn--sm shrink-0 !px-3"
                >
                  {t.snooze}
                </button>
                {isReady && (
                  <button type="button" onClick={() => session.timerAction(x.id, "done")} className="btn btn--dark btn--sm shrink-0 !px-4">
                    {t.ok}
                  </button>
                )}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
