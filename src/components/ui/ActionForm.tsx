"use client";

import { useState, useTransition } from "react";
import type { ActionResult } from "@/server/errors";
import { fr } from "@/i18n/fr";
import { Button } from "./Button";
import { FormMessage } from "./Field";
import { Sheet } from "./Sheet";

/**
 * Petit formulaire d'une action serveur (retirer, révoquer…) : confirmation facultative dans une feuille,
 * bouton désactivé pendant l'envoi et message d'erreur en ligne.
 */
export function ActionForm({
  action,
  fields,
  label,
  confirm,
  variant = "outline",
  ariaLabel,
}: {
  action: (formData: FormData) => Promise<ActionResult<unknown> | void>;
  fields: Record<string, string>;
  label: string;
  confirm?: string;
  variant?: "primary" | "outline" | "dark";
  ariaLabel?: string;
}) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const [asking, setAsking] = useState(false);

  return (
    <form
      className="flex flex-col items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (confirm && !asking) return setAsking(true);
        const formData = new FormData(event.currentTarget);
        startTransition(async () => {
          const result = await action(formData);
          setError(result && !result.ok ? result.error : undefined);
          setAsking(false);
        });
      }}
    >
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Button type="submit" variant={variant} busy={pending} aria-label={ariaLabel}>
        {label}
      </Button>
      {error && <FormMessage tone="error">{error}</FormMessage>}
      {confirm && (
        <Sheet open={asking} onClose={() => setAsking(false)} title={ariaLabel ?? label} busy={pending}>
          <p>{confirm}</p>
          <div className="flex flex-col gap-2">
            <Button type="submit" variant="danger" busy={pending}>
              {label}
            </Button>
            <Button type="button" variant="outline" disabled={pending} onClick={() => setAsking(false)}>
              {fr.common.keepAsIs}
            </Button>
          </div>
        </Sheet>
      )}
    </form>
  );
}
