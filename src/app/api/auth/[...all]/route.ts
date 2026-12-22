import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/server/auth";

/** Points d'entrée de Better Auth : vérification du lien magique, retours OAuth, session. */
export const GET = (request: Request) => toNextJsHandler(auth()).GET(request);

/**
 * En POST, seul le retour d'Apple (OAuth) est ouvert. Connexion, inscription et envois de liens passent par les actions
 * serveur (actions/auth.ts) : ici, ils échapperaient à leurs limites d'essais.
 */
export const POST = (request: Request) =>
  new URL(request.url).pathname.startsWith("/api/auth/callback/")
    ? toNextJsHandler(auth()).POST(request)
    : new Response(null, { status: 404 });
