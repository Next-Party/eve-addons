import { expect, it } from "vitest";
import { groupFits, nameFit } from "./eve-fit";

it("o nome entra na primeira linha da build; sem nome, fica o do jogo", () => {
  const fit = "[Rifter, PvP]\nDamage Control II\n\n[Empty Med slot]";
  expect(nameFit(fit, " Barata $1 [v2] ")).toBe(fit.replace("PvP", () => "Barata $1 v2"));
  expect(nameFit("[Rifter]\n", "Solo")).toBe("[Rifter, Solo]\n");
  expect(nameFit(fit, "  ")).toBe(fit);
});

it("agrupa as builds em ordem, com as sem grupo no fim", () => {
  const fits = ["", "PvP", "Mineração", "PvP"].map((folder, id) => ({ id, folder }));
  expect(groupFits(fits).map(([folder, members]) => [folder, members.map(({ id }) => id)])).toEqual([["Mineração", [2]], ["PvP", [1, 3]], ["", [0]]]);
});
