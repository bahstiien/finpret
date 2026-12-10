import "server-only";
import { timingSafeEqual } from "node:crypto";

/** Appel du planificateur (deploy/cron.sh) : `Authorization: Bearer <CRON_SECRET>`, comparé en temps constant. */
export const isCronRequest = (request: Request) => hasBearer(request, process.env.CRON_SECRET);

/** API de l'agent de prospection (/api/prospects) : clé à part, pour ne pas lui donner le secret des tâches planifiées. */
export const isProspectsRequest = (request: Request) => hasBearer(request, process.env.PROSPECTS_API_KEY);

function hasBearer(request: Request, secret: string | undefined): boolean {
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  return (
    !!secret && given.length === secret.length && timingSafeEqual(Buffer.from(given), Buffer.from(secret))
  );
}
