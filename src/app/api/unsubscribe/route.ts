import { NextResponse } from "next/server";
import { fr } from "@/i18n/fr";
import { type NotificationSettings, notificationsSchema } from "@/lib/settings";
import { json, withAdmin } from "@/server/db";
import { type UnsubscribeList, verifyUnsubscribeToken } from "@/server/emails";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const t = fr.unsubscribe;

/** Ce que coupe chaque lien de désinscription. */
const OFF = {
  news: { marketingEmails: false },
  reminders: { email: false, emailFallback: false },
  trial: { trialEmail: false },
} satisfies Record<UnsubscribeList, Partial<NotificationSettings>>;
const LISTS = Object.keys(OFF) as UnsubscribeList[];

function parseLink(request: Request): { userId: string; list: UnsubscribeList } | null {
  const params = new URL(request.url).searchParams;
  const userId = params.get("u") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(userId) || !verifyUnsubscribeToken(userId, params.get("t") ?? "")) return null;
  return { userId, list: LISTS.find((l) => l === params.get("l")) ?? "news" };
}

const invalid = () => NextResponse.json({ error: "token" }, { status: 400 });

const page = (title: string, body: string) =>
  new NextResponse(
    `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${t.title}</title><body style="font-family:sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem"><h1>${title}</h1>${body}</body></html>`,
    { headers: { "content-type": "text/html; charset=utf-8" } },
  );

/** Désinscription : bouton de la page de confirmation, ou en un clic par la messagerie (`List-Unsubscribe-Post`). */
export async function POST(request: Request) {
  const link = parseLink(request);
  if (!link) return invalid();
  await withAdmin(async (db) => {
    const data = await db
      .selectFrom("user_settings")
      .select("notifications")
      .where("user_id", "=", link.userId)
      .executeTakeFirst();
    const prefs = notificationsSchema.parse(data?.notifications ?? {});
    await db
      .updateTable("user_settings")
      .set({ notifications: json({ ...prefs, ...OFF[link.list] }) })
      .where("user_id", "=", link.userId)
      .execute();
  });
  return page(t.doneTitle, `<p>${t.done[link.list]}</p>`);
}

/** Lien de l'e-mail : confirmation seulement, car les antivirus de messagerie ouvrent les liens. */
export async function GET(request: Request) {
  const link = parseLink(request);
  if (!link) return invalid();
  // Sans `action`, le formulaire est envoyé à l'adresse de la page, jeton compris.
  return page(
    t.title,
    `<p>${t.confirm[link.list]}</p><form method="post"><button style="min-height:44px;padding:0 1.5rem;font-size:1rem">${t.button}</button></form>`,
  );
}
