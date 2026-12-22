"use client";

import { clearDraft } from "@/lib/onboarding-draft";
import { signOut } from "@/server/actions/auth";

/** Déconnexion : efface aussi le brouillon de l'onboarding gardé dans l'onglet. */
export function SignOutForm({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <form action={signOut} onSubmit={clearDraft} className={className}>
      {children}
    </form>
  );
}
