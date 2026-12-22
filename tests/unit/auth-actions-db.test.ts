import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fr } from "@/i18n/fr";
import { createTestDb, type TestDb } from "./pglite-db";

let testDb: TestDb;
const signInEmail = vi.fn();
const signInMagicLink = vi.fn<(input: unknown) => Promise<{ status: boolean }>>(async () => ({ status: true }));
const sendVerificationEmail = vi.fn<(input: unknown) => Promise<{ status: boolean }>>(async () => ({ status: true }));
const requestReset = vi.fn(async () => ({ status: true }));
const resetPasswordApi = vi.fn();

/** Comme Better Auth avec confirmation obligatoire : compte créé, ou compte fictif si l'adresse est déjà prise. */
async function signUpEmail({ body }: { body: { email: string; name: string } }) {
  const id = await testDb.admin(async (db) => {
    const row = await db
      .insertInto("auth.users")
      .values({ email: body.email, name: body.name })
      .onConflict((oc) => oc.doNothing())
      .returning("id")
      .executeTakeFirst();
    return row?.id ?? crypto.randomUUID();
  });
  return { token: null, user: { id } };
}

vi.mock("@/server/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/db")>()),
  withAdmin: (fn: Parameters<TestDb["admin"]>[0]) => testDb.admin(fn),
}));
vi.mock("@/server/auth", () => ({
  auth: () => ({
    api: {
      signInEmail,
      signInMagicLink,
      sendVerificationEmail,
      signUpEmail,
      requestPasswordReset: requestReset,
      resetPassword: resetPasswordApi,
    },
  }),
}));
vi.mock("@/server/associations", () => ({ approvedAssociation: async () => null }));
vi.mock("@/server/session", () => ({ requireUser: vi.fn() }));
// Une adresse IP par test : les limites d'envoi sont en mémoire.
let ip = 0;
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": `10.0.0.${ip}` }),
  cookies: async () => ({ set: vi.fn() }),
}));

import { sendExistingAccount } from "@/server/emails";
import {
  requestPasswordReset,
  resendSignupLink,
  resetPassword,
  signInWithEmail,
  signInWithPassword,
  signUpWithPassword,
} from "@/server/actions/auth";

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [k, v] of Object.entries(values)) data.set(k, v);
  return data;
};
const signup = (email: string, extra: Record<string, string> = {}) =>
  signUpWithPassword(
    { status: "idle" },
    form({ name: "Camille", email, password: "motdepasse", terms: "on", next: "/join/abc", ...extra }),
  );
const marketing = async (email: string) =>
  testDb.admin(async (db) => {
    const row = await db
      .selectFrom("user_settings")
      .innerJoin("auth.users", "auth.users.id", "user_settings.user_id")
      .select("notifications")
      .where("email", "=", email)
      .executeTakeFirstOrThrow();
    return (row.notifications as { marketingEmails?: boolean }).marketingEmails;
  });

// La durée plancher d'une seconde (temps de réponse constant) ne sert à rien ici.
const realTimeout = setTimeout;
vi.stubGlobal("setTimeout", (fn: () => void) => realTimeout(fn, 0));
const muteErrors = () => vi.spyOn(console, "error").mockImplementation(() => {});

/** Autre copie de la librairie : même forme, mais une classe différente (`instanceof` échoue). */
class APIError extends Error {
  override name = "APIError";
  constructor(readonly statusCode: number) {
    super();
  }
}

beforeAll(async () => {
  testDb = await createTestDb();
}, 60_000);
afterAll(() => testDb.close());
beforeEach(() => {
  ip++;
  vi.clearAllMocks();
});

describe("signInWithPassword", () => {
  const login = () =>
    signInWithPassword({ status: "idle" }, form({ email: "a@test.fr", password: "motdepasse" }));

  it("adresse non confirmée : le dit, même si l'erreur vient d'une autre copie de la librairie", async () => {
    signInEmail.mockRejectedValueOnce(new APIError(403));
    expect(await login()).toMatchObject({ status: "error", message: fr.login.notVerified });
    expect(sendVerificationEmail).toHaveBeenCalledTimes(1);
  });

  it("adresse non confirmée et envoi en panne : ne dit pas que le lien est parti", async () => {
    muteErrors();
    signInEmail.mockRejectedValueOnce(new APIError(403));
    sendVerificationEmail.mockRejectedValueOnce(new Error("Brevo"));
    expect(await login()).toMatchObject({ status: "error", message: fr.login.notVerifiedUnsent });
  });

  it("base en panne : n'accuse pas le mot de passe et note l'erreur", async () => {
    const log = muteErrors();
    signInEmail.mockRejectedValueOnce(new Error("ECONNREFUSED"));
    expect(await login()).toEqual({ status: "error", message: fr.login.failed, fields: { email: "a@test.fr" } });
    expect(log).toHaveBeenCalledOnce();
  });

  it("mauvais mot de passe : garde l'autre message", async () => {
    signInEmail.mockRejectedValueOnce(new APIError(401));
    expect(await login()).toMatchObject({ status: "error", message: fr.login.badCredentials });
  });
});

describe("signUpWithPassword", () => {
  it("code d'association faux : rend la saisie, sauf le mot de passe", async () => {
    const state = await signup("code@test.fr", { code: "FAUX", news: "on" });
    expect(state).toEqual({
      status: "error",
      message: fr.login.codeUnknown,
      field: "code",
      fields: { email: "code@test.fr", code: "FAUX", terms: true, news: true },
    });
  });

  it("e-mails d'information : seulement avec la case cochée", async () => {
    await signup("sans@test.fr");
    await signup("avec@test.fr", { news: "on" });
    expect(await marketing("sans@test.fr")).toBe(false);
    expect(await marketing("avec@test.fr")).toBe(true);
    expect(signInMagicLink).not.toHaveBeenCalled();
  });

  it("adresse déjà inscrite : même réponse, l'e-mail part au plus trois fois et ne change pas le compte", async () => {
    const first = await signup("deja@test.fr");
    for (let i = 0; i < 4; i++) expect(await signup("deja@test.fr", { news: "on" })).toMatchObject({ status: "verify" });
    expect(first).toMatchObject({ status: "verify", email: "deja@test.fr" });
    expect(signInMagicLink).toHaveBeenCalledTimes(3);
    expect(signInMagicLink.mock.calls[0]![0]).toMatchObject({
      body: { email: "deja@test.fr", callbackURL: "/join/abc", metadata: { existingAccount: true } },
    });
    expect(await marketing("deja@test.fr")).toBe(false);
  });

  it("envoi en panne : le dit, de la même façon que l'adresse soit connue ou non", async () => {
    muteErrors();
    sendVerificationEmail.mockRejectedValueOnce(new Error("Brevo"));
    const unknown = await signup("panne@test.fr");
    signInMagicLink.mockRejectedValueOnce(new Error("Brevo"));
    const known = await signup("panne@test.fr");
    expect(unknown).toMatchObject({ status: "verify", unsent: true });
    expect(known).toEqual(unknown);
  });
});

describe("resendSignupLink", () => {
  const resend = (email: string) =>
    resendSignupLink({ status: "idle" }, form({ email, next: "/join/abc" }));

  it("compte à confirmer : renvoie la confirmation avec la page de retour, trois fois par heure au plus", async () => {
    await signup("renvoi@test.fr");
    expect(sendVerificationEmail).toHaveBeenCalledTimes(1);
    sendVerificationEmail.mockClear();
    expect(await Promise.all([1, 2, 3].map(() => resend("renvoi@test.fr")))).toEqual(
      Array(3).fill({ status: "sent", email: "renvoi@test.fr" }),
    );
    expect(sendVerificationEmail.mock.calls[0]![0]).toMatchObject({ body: { callbackURL: "/join/abc" } });
    expect(await resend("renvoi@test.fr")).toEqual({ status: "error", message: fr.login.tooMany });
    expect(sendVerificationEmail).toHaveBeenCalledTimes(3);
  });

  it("compte déjà confirmé : renvoie l'e-mail « tu as déjà un compte », avec la même réponse", async () => {
    await testDb.admin((db) =>
      db.insertInto("auth.users").values({ email: "ok@test.fr", email_verified: true }).execute(),
    );
    expect(await resend("ok@test.fr")).toEqual({ status: "sent", email: "ok@test.fr" });
    expect(signInMagicLink).toHaveBeenCalledTimes(1);
    expect(sendVerificationEmail).not.toHaveBeenCalled();
  });
});

describe("envoi de liens en rafale", () => {
  it.each([
    ["lien de connexion", signInWithEmail, signInMagicLink],
    ["mot de passe oublié", requestPasswordReset, requestReset],
  ] as const)("%s : 20 adresses par heure et par adresse IP", async (_name, action, api) => {
    const send = (i: number) => action({ status: "idle" }, form({ email: `rafale${i}@test.fr` }));
    for (let i = 0; i < 20; i++) expect(await send(i)).toMatchObject({ status: "sent" });
    expect(await send(20)).toEqual({ status: "error", message: fr.login.tooMany });
    expect(api).toHaveBeenCalledTimes(20);
  });
});

describe("resetPassword", () => {
  const reset = () => resetPassword({ status: "idle" }, form({ token: "t", password: "nouveau-mdp" }));

  it("lien périmé, ou base en panne : deux messages", async () => {
    muteErrors();
    resetPasswordApi.mockRejectedValueOnce(new APIError(400));
    expect(await reset()).toEqual({ status: "error", message: fr.login.resetInvalid });
    resetPasswordApi.mockRejectedValueOnce(new Error("ECONNREFUSED"));
    expect(await reset()).toEqual({ status: "error", message: fr.errors.generic });
  });
});

describe("e-mail « tu as déjà un compte »", () => {
  it("porte le lien de connexion et le lien de réinitialisation", async () => {
    vi.stubEnv("BREVO_API_KEY", "xkeysib-test");
    vi.stubEnv("EMAIL_FROM", "rappels@finpret.app");
    vi.stubEnv("APP_URL", "https://finpret.app");
    const fetchMock = vi.fn<typeof fetch>(async () => new Response("{}", { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await sendExistingAccount("a@test.fr", "https://finpret.app/api/auth/magic-link/verify?token=t")).toEqual({
      ok: true,
    });
    const { subject, textContent } = JSON.parse(fetchMock.mock.calls[0]![1]!.body as string);
    expect(subject).toBe("Tu as déjà un compte Fin Prêt");
    expect(textContent).toContain("https://finpret.app/api/auth/magic-link/verify?token=t");
    expect(textContent).toContain("https://finpret.app/login/oublie");
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
});
