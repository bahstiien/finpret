"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { FormMessage, SelectField, TextField } from "@/components/ui/Field";
import { fr } from "@/i18n/fr";
import { FEATURES } from "@/lib/features";
import { InviteLink } from "@/components/settings/InviteLink";
import { createInvitation, type InviteState } from "@/server/actions/households";

const t = fr.settingsHousehold;

export function InviteForm({ householdId, householdName }: { householdId: string; householdName: string }) {
  const [state, action, pending] = useActionState<InviteState, FormData>(createInvitation, {});

  return (
    <div className="flex flex-col gap-4">
      <form action={action} className="flex flex-col gap-4">
        <input type="hidden" name="householdId" value={householdId} />
        <SelectField id="invite-role" name="role" label={t.inviteRole} defaultValue="member">
          {(FEATURES.viewerRole
            ? (["member", "viewer", "admin"] as const)
            : (["member", "admin"] as const)
          ).map((r) => (
            <option key={r} value={r}>
              {fr.roles[r]} — {fr.roleHints[r]}
            </option>
          ))}
        </SelectField>
        <TextField id="invite-email" name="email" type="email" label={t.inviteEmail} autoComplete="off" />
        {state.error && <FormMessage tone="error">{state.error}</FormMessage>}
        <Button type="submit" busy={pending}>
          {t.inviteCreate}
        </Button>
      </form>

      {state.token && <InviteLink key={state.token} token={state.token} householdName={householdName} />}
    </div>
  );
}
