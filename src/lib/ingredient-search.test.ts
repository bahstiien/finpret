import { expect, test } from "vitest";
import { searchIngredients } from "./ingredient-search";

const options = ["Chorizo", "Vinaigre de riz", "Riz", "Pâtes", "Riz arborio"].map((label) => ({
  key: label,
  label,
}));

test("« riz » propose le riz avant le chorizo", () => {
  expect(searchIngredients(options, "riz").map((o) => o.label)).toEqual([
    "Riz",
    "Riz arborio",
    "Vinaigre de riz",
    "Chorizo",
  ]);
});

test("ignore les accents, la recherche vide et ce qui ne correspond pas", () => {
  expect(searchIngredients(options, "pates").map((o) => o.label)).toEqual(["Pâtes"]);
  expect(searchIngredients(options, " ")).toEqual([]);
  expect(searchIngredients(options, "xyz")).toEqual([]);
});
