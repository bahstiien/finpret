import { expect, test } from "@playwright/test";

// Le précache se télécharge en entier dès la première visite : les photos de recettes y ajoutaient 87 Mo.
test("le service worker ne précharge aucune photo", async ({ request }) => {
  const sw = await (await request.get("/sw.js")).text();
  // Témoin : la liste du précache est bien dans ce fichier (séparateur `\\` sur un build Windows).
  expect(sw).toMatch(/icons[\\/]+[\w-]+\.png/);
  expect(sw.match(/[\w-]+\.(webp|avif|jpe?g)\b/g) ?? []).toEqual([]);
});
