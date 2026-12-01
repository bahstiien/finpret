import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { menusFromBytes, menusFromFile, sniff } from "@/server/canteen-import";

const file = (name: string) => new Uint8Array(readFileSync(`tests/fixtures/canteen/${name}`));

describe("import du menu de la cantine", () => {
  it("un PDF d'exemple donne des menus datés à valider", async () => {
    expect(await menusFromBytes(file("menu-exemple.pdf"), "2026-10-15")).toEqual([
      { date: "2026-10-19", text: "Carottes rapees Coquillettes bolognaise Yaourt nature" },
      { date: "2026-10-20", text: "Filet de colin, riz pilaf Compote" },
      { date: "2026-10-22", text: "Omelette, puree de potiron Fromage blanc" },
      { date: "2026-10-23", text: "Poulet roti, haricots verts Fruit de saison" },
    ]);
  });

  it("le menu en grille de Rambouillet : un jour par colonne, sans goûter, bandeaux ni vacances", async () => {
    const menus = await menusFromBytes(file("rambouillet.pdf"), "2026-11-01");
    expect(menus[0]).toEqual({
      date: "2026-11-02",
      text:
        "Radis roses et beurre, Sauté de boeuf lr sauce échalote, Crêpe à l'emmental, Purée de potiron et " +
        "pommes de terre, Yaourt nature lait entier bio de la Bergerie de Rambouillet, Moelleux parfum chocolat",
    });
    // 7 semaines d'école (le 11 novembre est férié), puis les vacances de Noël ignorées.
    expect(menus).toHaveLength(34);
    expect(menus.some((m) => m.date === "2026-11-11")).toBe(false);
    expect(menus.at(-1)!.date).toBe("2026-12-18");
    expect(menus.every((m) => !/\*|Menu 4C|Vacances/i.test(m.text))).toBe(true);
    // Goûter du mercredi 9 décembre (pain de mie, confiture) laissé de côté.
    expect(menus.find((m) => m.date === "2026-12-09")!.text).not.toContain("Pain de mie");
  });

  it("reconnaît le type d'un fichier à ses premiers octets", () => {
    expect(sniff(file("rambouillet.pdf"))?.kind).toBe("pdf");
    expect(sniff(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))?.kind).toBe("image");
    expect(sniff(new TextEncoder().encode("<!doctype html><p>Lundi 2 novembre</p>"))?.kind).toBe("html");
  });

  it("un fichier illisible ou une photo sans modèle de langage donnent une erreur claire", async () => {
    expect(await menusFromFile(new TextEncoder().encode("pas un pdf"), "2026-11-01")).toEqual({
      ok: false,
      error: "unreadable",
    });
    expect(await menusFromFile(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0]), "2026-11-01")).toEqual({
      ok: false,
      error: "noModel",
    });
  });
});
