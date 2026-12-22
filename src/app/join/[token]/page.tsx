import type { Metadata } from "next";
import Link from "next/link";
import { CenteredPage, Logo } from "@/components/ui/Card";
import { FormMessage } from "@/components/ui/Field";
import { ActionForm } from "@/components/ui/ActionForm";
import { fr } from "@/i18n/fr";
import { acceptInvitation } from "@/server/actions/households";
import { rpcRows } from "@/server/db";
import type { HouseholdRole } from "@/server/db.types";
import { getUser, withSession } from "@/server/session";
import { buttonClass } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Invitation", robots: { index: false } };

export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const data = await withSession((db) =>
    rpcRows<{ household_name: string; role: HouseholdRole; status: "valid" | "expired" | "used" }>(
      db,
      "get_invitation",
      { p_token: token },
    ),
  ).catch(() => []);
  const invitation = data[0];
  const user = await getUser();

  return (
    <CenteredPage>
      <Logo />
      {!invitation ? (
        <FormMessage tone="error">{fr.join.notFound}</FormMessage>
      ) : invitation.status !== "valid" ? (
        <FormMessage tone="error">{fr.join[invitation.status]}</FormMessage>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <h1 className="t-1">{fr.join.title(invitation.household_name)}</h1>
            <p className="muted">{fr.join.lead(fr.roles[invitation.role])}</p>
          </div>
          {user ? (
            <ActionForm
              action={acceptInvitation.bind(null, token)}
              fields={{}}
              label={fr.join.accept}
              variant="primary"
            />
          ) : (
            <div className="flex flex-col gap-3">
              <p>{fr.join.accountNeeded}</p>
              <Link
                href={`/login?mode=inscription&next=${encodeURIComponent(`/join/${token}`)}`}
                className={buttonClass()}
              >
                {fr.join.signupFirst}
              </Link>
              <p className="mt-3">{fr.join.haveAccount}</p>
              <Link
                href={`/login?next=${encodeURIComponent(`/join/${token}`)}`}
                className={buttonClass({ variant: "outline" })}
              >
                {fr.join.loginFirst}
              </Link>
            </div>
          )}
        </>
      )}
    </CenteredPage>
  );
}
