import { describe, expect, it } from "vitest";
import { equipmentOf } from "./equipment";

describe("equipmentOf", () => {
  it("met les modes de cuisson d'abord, puis les ustensiles des étapes, sans doublon", () => {
    expect(
      equipmentOf(
        ["four", "feu", "plan"],
        ["Poêle le poulet.", "Enfourne au four 20 min.", "Égoutte les pâtes."],
      ),
    ).toEqual(["plaques de cuisson", "four", "poêle", "passoire"]);
  });

  it("ignore les faux amis : fromage râpé, moules marinières", () => {
    expect(equipmentOf([], ["Ajoute le fromage râpé.", "Sers les moules marinières."])).toEqual([]);
    expect(equipmentOf([], ["Râpe la carotte dans un saladier."])).toEqual(["saladier", "râpe"]);
  });

  it("reconnaît « enfourne », le robot et le blender des goûters", () => {
    expect(equipmentOf([], ["Robot pâtissier : pétris.", "Enfourne 25 min.", "Au blender : 20 s."])).toEqual([
      "four",
      "robot de cuisine",
      "blender",
    ]);
  });

  it("déduit la casserole des féculents et la poêle de « fais revenir » sans récipient nommé", () => {
    expect(equipmentOf([], ["Cuis {riz} de riz.", "Fais revenir l'oignon."])).toEqual(["casserole", "poêle"]);
    expect(equipmentOf([], ["Fais revenir l'oignon dans une cocotte."])).toEqual(["cocotte"]);
  });

  it("reconnaît plaque, ramequins et papillotes, sans confondre avec les plaques de cuisson", () => {
    expect(equipmentOf([], ["Enfourne sur une plaque 12 min.", "Répartis dans 6 ramequins."])).toEqual([
      "four",
      "plaque du four",
      "ramequins",
    ]);
    expect(equipmentOf([], ["Allume les plaques de cuisson.", "Ferme les papillotes."])).toEqual([
      "papier cuisson",
    ]);
  });

  it("chocolat fondu : casserole, sauf au micro-ondes", () => {
    expect(equipmentOf([], ["Fais fondre {chocolat} de chocolat."])).toEqual(["casserole"]);
    expect(equipmentOf([], ["Fais fondre {chocolat} de chocolat 1 min au micro-ondes."])).toEqual([
      "micro-ondes",
    ]);
  });
});
