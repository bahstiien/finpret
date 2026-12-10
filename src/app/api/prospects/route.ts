import { type NextRequest, NextResponse } from "next/server";
import { isProspectsRequest } from "@/server/cron-auth";
import { prospectSchema, upsertProspect } from "@/server/prospects";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Pipeline associations alimenté par l'agent de prospection : `Authorization: Bearer <PROSPECTS_API_KEY>`,
 * corps JSON `{ email, association, school?, city?, families?, stage?, note? }`. Idempotent par adresse e-mail.
 */
export async function POST(request: NextRequest) {
  if (!isProspectsRequest(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const parsed = prospectSchema.safeParse(body);
  if (!parsed.success)
    return NextResponse.json({ error: "invalid", issues: parsed.error.issues }, { status: 400 });
  return NextResponse.json(await upsertProspect(parsed.data));
}
