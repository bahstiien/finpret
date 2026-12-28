"use client";

import { useState, useTransition } from "react";
import { subscribeDevice } from "@/components/settings/push-device";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FormMessage } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { clock } from "@/engine/school-notes";
import { fr } from "@/i18n/fr";
import type { NotificationSettings } from "@/lib/settings";
import { isNetworkError } from "@/lib/network-error";
import { tipDismissedAction } from "@/server/actions/getting-started";
import { saveNotifications } from "@/server/actions/settings";

const t = fr.school.reminder;

/** « On te prévient la veille ? » (spec-papiers-ecole.md §2.7), pour un compte sans notification ni e-mail de rappel. */
export function ReminderCard({ settings }: { settings: NotificationSettings }) {
  const toast = useToast();
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  if (hidden) return null;

  const accept = (channel: "push" | "email") =>
    startTransition(async () => {
      setError("");
      try {
        if (channel === "push") {
          const problem = await subscribeDevice();
          if (problem) return setError(problem);
        }
        const res = await saveNotifications({
          ...settings,
          [channel]: true,
          // La carte promet un seul message : les autres rappels restent coupés, à rallumer dans les réglages.
          dinner: { ...settings.dinner, enabled: false },
          thaw: { ...settings.thaw, enabled: false },
          shoppingReady: false,
          sessionStart: false,
          school: { ...settings.school, enabled: true },
          consentAt: settings.consentAt ?? new Date().toISOString(),
        });
        if (!res.ok) return setError(res.error);
      } catch (e) {
        if (!isNetworkError(e)) throw e;
        return setError(fr.school.offline);
      }
      toast(fr.school.saved);
      setHidden(true);
    });

  return (
    <Card padding="cozy" tone="yellow" className="flex flex-col gap-3" data-testid="school-reminder">
      <h2 className="t-3">{t.title}</h2>
      <p>{t.text(clock(settings.school.time))}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" size="sm" busy={pending} onClick={() => accept("push")}>
          {t.push}
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => accept("email")}>
          {t.email}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={pending}
          onClick={() => {
            setHidden(true);
            void tipDismissedAction("school_reminder");
          }}
        >
          {t.no}
        </Button>
      </div>
      {error && <FormMessage tone="error">{error}</FormMessage>}
    </Card>
  );
}
