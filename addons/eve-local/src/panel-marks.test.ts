import { describe, expect, it } from "vitest";
import { nextScanSeconds, ownMarkLevel, toggleMark } from "./panel-marks";

const MARKS = [
  { name: "Vex Arcturus", level: "high" as const, note: "cyno" },
  { name: "Corp X", level: "safe" as const, note: "" },
];

describe("toggleMark", () => {
  it("marca um piloto novo como ameaça ou amigo", () => {
    expect(toggleMark(MARKS, "Lia Brandt", "safe")).toContainEqual({ name: "Lia Brandt", level: "safe", note: "" });
    expect(toggleMark([], "Mira Solenne", "high")).toEqual([{ name: "Mira Solenne", level: "high", note: "" }]);
  });

  it("o mesmo nível de novo desmarca, sem importar maiúsculas", () => {
    expect(toggleMark(MARKS, "vex arcturus", "high")).toEqual([MARKS[1]]);
  });

  it("o outro nível troca a marca e guarda o motivo e o nome como estavam", () => {
    const changed = toggleMark(MARKS, "vex arcturus", "safe");
    expect(changed).toHaveLength(2);
    expect(changed).toContainEqual({ name: "Vex Arcturus", level: "safe", note: "cyno" });
  });
});

describe("ownMarkLevel", () => {
  it("só a marca com o nome do piloto", () => {
    expect(ownMarkLevel(MARKS, "VEX ARCTURUS")).toBe("high");
    expect(ownMarkLevel(MARKS, "Odo Fenwick")).toBeNull();
  });
});

describe("nextScanSeconds", () => {
  it("dá a volta nos tempos e volta ao primeiro", () => {
    expect(nextScanSeconds(10)).toBe(20);
    expect(nextScanSeconds(60)).toBe(0);
    expect(nextScanSeconds(0)).toBe(10);
  });
});
