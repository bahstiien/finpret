"use client";

import { useEffect } from "react";
import { Button, EmptyState } from "@/components/ui";
import { fr } from "@/i18n/fr";

/** Erreur inattendue dans un onglet : la navigation reste en place et on peut réessayer sans recharger. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <EmptyState title={fr.common.errorTitle} action={<Button onClick={reset}>{fr.common.retry}</Button>}>
      {fr.common.errorText}
    </EmptyState>
  );
}
