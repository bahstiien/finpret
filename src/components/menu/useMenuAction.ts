"use client";

import { useTransition } from "react";
import { useToast } from "@/components/ui/Toast";
import { fr } from "@/i18n/fr";
import { isNetworkError } from "@/lib/network-error";

type Result = { ok: true; data: { message: string } } | { ok: false; error: string };

/** Lance une action du Menu et affiche son message (ou son erreur, coupure réseau comprise) dans un toast. */
export function useMenuAction() {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<Result>, after?: () => void, undo?: () => Promise<Result>) =>
    startTransition(async () => {
      const res = await action().catch((e: unknown): Result => {
        if (!isNetworkError(e)) throw e;
        return { ok: false, error: fr.errors.network };
      });
      if (res.ok) {
        toast(res.data.message, "info", undo && { label: fr.common.undo, onClick: () => run(undo) });
        after?.();
      } else toast(res.error, "error");
    });
  return { run, pending };
}
