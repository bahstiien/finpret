import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/server/admin";
import { withAdmin } from "@/server/db";
import { tutoPdfFor } from "@/server/kit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Fiche tuto (PDF avec le QR code de l'association) téléchargée depuis le back-office, quel que soit le statut. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return new NextResponse(null, { status: 404 });
  const code = await withAdmin((db) =>
    db.selectFrom("associations").select("code").where("id", "=", id.data).executeTakeFirst(),
  );
  const pdf = code && (await tutoPdfFor(id.data, new URL(request.url).origin));
  if (!pdf) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="fiche-tuto-${code.code}.pdf"`,
      "cache-control": "private, no-store",
    },
  });
}
