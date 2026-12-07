import { render } from "@react-email/render";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { CancellationConfirmedEmail } from "@/emails/templates";

describe("e-mail de confirmation de résiliation (L215-1-1)", () => {
  it("confirme la réception, donne la date de fin et les effets", async () => {
    const text = await render(
      createElement(CancellationConfirmedEmail, {
        receivedOn: "7 décembre 2026",
        endDate: "4 janvier 2027",
        url: "https://finpret.app/settings/subscription",
      }),
      { plainText: true },
    );
    expect(text).toContain("le 7 décembre 2026, ta demande de résiliation");
    expect(text).toContain("Fin de l'abonnement : 4 janvier 2027");
    expect(text).toContain("aucun nouveau prélèvement");
    expect(text).toContain("accès gratuit");
    expect(text).toContain("https://finpret.app/settings/subscription");
  });
});
