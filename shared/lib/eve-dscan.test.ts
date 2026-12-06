import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { countShips, parseDscan } from "./eve-dscan";

const classes = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../public/data/ships.json"), "utf8")) as Record<string, Record<string, string>>;

describe("eve-dscan", () => {
  it("conta as naves por classe, das maiores para as menores", () => {
    const text = ["587\tAna's Rifter\tRifter\t1.234 km", "585\tSlasher\tSlasher\t-", "587\tx\tRifter\t2 AU", "11567\tAvatar\tAvatar\t14 AU", "16213\tTorre\tCaldari Control Tower\t3 AU", ""].join("\r\n");
    expect(countShips(parseDscan(text)!, classes)).toEqual([
      { name: "Titan", count: 1, ships: [["Avatar", 1]] },
      { name: "Frigate", count: 3, ships: [["Rifter", 2], ["Slasher", 1]] },
    ]);
  });

  it("a lista do Local e outros textos não são D-scan", () => {
    expect([parseDscan(""), parseDscan("Vex Orlan\nMira Dastan"), parseDscan("587\tx\tRifter\t-\nVex Orlan")]).toEqual([null, null, null]);
  });
});
