"use client";

import { useEffect, useState, useTransition } from "react";
import { Button, LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Checklist, type ChecklistItem } from "@/components/ui/Checklist";
import { useToast } from "@/components/ui/Toast";
import { STEPS, type StepKey } from "@/engine/getting-started";
import { fr } from "@/i18n/fr";
import {
  chooseSoloAction,
  dismissChecklistAction,
  restartChecklistAction,
} from "@/server/actions/getting-started";

const t = fr.gettingStarted.checklist;
const STORAGE_KEY = "fp_checklist_collapsed";

export type ChecklistCardData = {
  mode: "card" | "success";
  done: Record<StepKey, boolean>;
  doneCount: number;
  total: number;
  next: StepKey | null;
  autoCollapsed: boolean;
  /** Seul l'administrateur envoie des invitations (SPEC §3). */
  isAdmin: boolean;
  sessionStarted: boolean;
  /** Début de la semaine suivante si elle peut être préparée maintenant. */
  prepareNextStart: string | null;
  /** Menu en cours de revue : l'action banane de l'écran est « Valider mon menu », pas l'étape de la checklist. */
  reviewing: boolean;
};

const HREF: Partial<Record<StepKey, string>> = {
  adjust_meal: "/semaine?vue=organiser#plats",
  invite: "/settings/household",
  shop: "/courses",
  start_session: "/session",
  finish_session: "/session",
};

/** Carte « Ta première semaine » : état calculé côté serveur, aucune logique métier ici (CLAUDE.md, règle 4). */
export function ChecklistCard({ data }: { data: ChecklistCardData }) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [closed, setClosed] = useState(false);
  const [stored, setStored] = useState<boolean | null>(null);
  useEffect(() => {
    // Réduction : commodité par appareil ; sans stockage, la carte reste développée.
    try {
      const v = window.localStorage.getItem(STORAGE_KEY);
      if (v !== null) setStored(v === "1");
    } catch {
      /* stockage indisponible */
    }
  }, []);
  const collapsed = stored ?? data.autoCollapsed;
  const toggle = () => {
    const next = !collapsed;
    setStored(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
    } catch {
      /* stockage indisponible */
    }
  };

  // La carte disparaît au clic : la réponse du serveur peut tarder (vu en CI) et laissait un bouton grisé.
  const dismiss = () => {
    setClosed(true);
    start(async () => {
      try {
        await dismissChecklistAction();
      } catch {
        setClosed(false);
        toast(fr.errors.generic, "error");
        return;
      }
      toast(t.dismissed, "info", {
        label: t.undo,
        onClick: () => {
          setClosed(false);
          void restartChecklistAction();
        },
      });
    });
  };

  if (closed) return null;

  if (data.mode === "success") {
    return (
      <Card tone="green" className="page-enter flex flex-col gap-3" data-testid="checklist-success">
        <h2 className="t-2">{t.success.title}</h2>
        <p>{t.success.text}</p>
        {/* Divulgation progressive : le batch du week-end n'est proposé qu'une fois la 1re session terminée. */}
        <p className="t-small">{t.success.more}</p>
        <div className="flex flex-wrap gap-2">
          <LinkButton href="/settings/menu" variant="secondary" size="sm">
            {t.success.weekend}
          </LinkButton>
        </div>
        <div className="flex flex-wrap gap-2">
          {data.prepareNextStart && (
            <LinkButton href={`/semaine/nouvelle?start=${data.prepareNextStart}`}>
              {t.success.next}
            </LinkButton>
          )}
          <Button type="button" variant="outline" disabled={pending} onClick={dismiss}>
            {t.success.close}
          </Button>
        </div>
      </Card>
    );
  }

  const items: ChecklistItem[] = STEPS.map((key) => {
    const s = t.steps[key];
    const done = data.done[key];
    const hint = "hint" in s ? s.hint : undefined;
    const cta =
      // Rien à terminer tant que la session n'est pas lancée : l'étape d'avant porte déjà ce bouton.
      key === "finish_session" && data.sessionStarted
        ? t.steps.finish_session.ctaResume
        : "cta" in s
          ? s.cta
          : null;
    const variant = data.next !== key ? "outline" : data.reviewing ? "dark" : "primary";
    return {
      key,
      label: s.label,
      hint,
      done,
      doneLabel: t.done,
      optionalLabel: key === "invite" ? t.optional : undefined,
      actions:
        key === "invite" ? (
          <>
            {data.isAdmin && (
              <LinkButton href={HREF.invite!} variant="outline" size="sm">
                {t.steps.invite.cta}
              </LinkButton>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  await chooseSoloAction();
                  toast(t.soloDone);
                })
              }
            >
              {t.steps.invite.solo}
            </Button>
          </>
        ) : cta && HREF[key] ? (
          <LinkButton href={HREF[key]!} variant={variant} size="sm">
            {cta}
          </LinkButton>
        ) : undefined,
    };
  });

  return (
    <Checklist
      title={t.title}
      subtitle={t.subtitle}
      progressText={t.progress(data.doneCount, data.total)}
      progressLabel={t.progressLabel(data.doneCount, data.total)}
      value={(data.doneCount / data.total) * 100}
      items={items}
      collapsed={collapsed}
      onToggle={toggle}
      toggleLabel={collapsed ? t.expand : t.collapse}
      footer={
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={pending}
          onClick={dismiss}
          className="self-start"
        >
          {t.dismiss}
        </Button>
      }
    />
  );
}
