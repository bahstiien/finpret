// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";
import { fr } from "@/i18n/fr";
import { LoginForm } from "./LoginForm";

const server = vi.hoisted(() => ({ signUp: vi.fn(), resend: vi.fn() }));
vi.mock("@/server/actions/auth", () => ({
  signUpWithPassword: server.signUp,
  resendSignupLink: server.resend,
  signInWithEmail: vi.fn(),
  signInWithPassword: vi.fn(),
  signInWithProvider: vi.fn(),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

test("lien d'inscription non parti : l'écran le dit jusqu'à un renvoi réussi", async () => {
  const email = "a@test.fr";
  const page = document.body.appendChild(document.createElement("div"));
  await act(async () => createRoot(page).render(<LoginForm next="/onboarding" initialMode="signup" />));
  // `submit` direct : la validation du navigateur n'est pas le sujet.
  const submit = () =>
    act(
      async () =>
        void page
          .querySelector("form")!
          .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
    );

  server.signUp.mockResolvedValue({ status: "verify", email, next: "/onboarding", fields: {}, unsent: true });
  await submit();
  expect(page.textContent).toContain(fr.login.unsentTitle);
  expect(page.textContent).not.toContain(fr.login.verifySent(email));

  server.resend.mockResolvedValueOnce({ status: "error", message: fr.login.unsent });
  await submit();
  expect(page.textContent).toContain(fr.login.unsent);

  server.resend.mockResolvedValueOnce({ status: "sent", email });
  await submit();
  expect(page.textContent).toContain(fr.login.resent(email));
  expect(page.textContent).not.toContain(fr.login.unsentTitle);
});
