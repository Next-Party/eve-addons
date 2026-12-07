import { expect, it } from "vitest";
import { groupFits, nameFit, searchFits, startingList } from "./eve-fit";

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

it("procura por nave, nome, autor ou grupo, sem diferenciar maiúsculas", () => {
  const fits = [
    { id: 1, ship: "Rifter", name: "Tackle", author: "Vex", folder: "PvP" },
    { id: 2, ship: "Heron", name: "Exploração", author: "Mira", folder: "" },
  ];
  expect(searchFits(fits, " rIFT ").map(({ id }) => id)).toEqual([1]);
  expect(searchFits(fits, "mira").map(({ id }) => id)).toEqual([2]);
  expect(searchFits(fits, "pvp").map(({ id }) => id)).toEqual([1]);
  expect(searchFits(fits, "").map(({ id }) => id)).toEqual([1, 2]);
});

it("o painel abre nas builds da pessoa ou no servidor escolhido por último", () => {
  const communities = [{ id: "a" }, { id: "b" }];
  expect(startingList("mine", "b", communities)).toBe("");
  expect(startingList("server", "b", communities)).toBe("b");
  // O servidor de antes saiu da lista: vale o primeiro.
  expect(startingList("server", "x", communities)).toBe("a");
  expect(startingList("server", null, communities)).toBe("a");
  expect(startingList("server", null, [])).toBe("");
});
