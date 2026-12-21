"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { fr } from "@/i18n/fr";

const t = fr.settingsHousehold;

/** Lien d'invitation à copier ou partager. Rendu seulement après une action : l'adresse vient du navigateur. */
export function InviteLink({ token, householdName }: { token: string; householdName: string }) {
  const id = useId();
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}/join/${token}`;
  return (
    <Card as="div" tone="banane" padding="cozy" className="flex w-full flex-col gap-3">
      <label htmlFor={id} className="field-label">
        {t.inviteLink}
      </label>
      <input
        id={id}
        readOnly
        value={link}
        onFocus={(e) => e.currentTarget.select()}
        className="input mono"
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="dark"
          onClick={async () => {
            await navigator.clipboard.writeText(link);
            setCopied(true);
          }}
        >
          {copied ? t.copied : t.copy}
        </Button>
        {"share" in navigator && (
          <Button
            type="button"
            variant="outline"
            onClick={() => navigator.share({ text: t.shareText(householdName), url: link }).catch(() => {})}
          >
            {t.share}
          </Button>
        )}
      </div>
    </Card>
  );
}

/** Lien d'une invitation en attente, affiché à la demande : il n'est plus perdu après sa création. */
export function PendingInviteLink({ who, ...props }: { token: string; householdName: string; who: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-expanded={open}
        aria-label={`${open ? t.hideLink : t.showLink} : ${who}`}
        onClick={() => setOpen(!open)}
      >
        {open ? t.hideLink : t.showLink}
      </Button>
      {open && <InviteLink {...props} />}
    </>
  );
}
