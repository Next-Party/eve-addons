import { describe, expect, it } from "vitest";
import { copiedPilots, marksFromStandings, marksFromText, marksToText, mergeMarks, rankPilots, readScanSettings, scanSummary, threatOf } from "./eve-threat";

const pilot = (id: number, corporation: string | null = null, alliance: string | null = null) => ({ id, name: `P${id}`, corporation, alliance });
const stats = (id: number, danger: number | null) => ({ id, kills: 1, losses: 1, danger, roles: [] });

describe("eve-threat", () => {
  it("o nível sai do histórico, e a marca da pessoa vence", () => {
    expect([90, 60, 59, 35, 34, 0, null].map((danger) => threatOf(pilot(1), stats(1, danger), []))).toEqual(["high", "high", "medium", "medium", "low", "low", "unknown"]);
    expect(threatOf(pilot(1), undefined, [])).toBe("unknown");
    const marks = [
      { name: "corp x", level: "high" as const, note: "" },
      { name: "Amigos", level: "safe" as const, note: "" },
    ];
    expect(threatOf(pilot(1, "Corp X"), stats(1, 0), marks)).toBe("high");
    expect(threatOf(pilot(1, null, "Amigos"), stats(1, 99), marks)).toBe("safe");
    expect(threatOf(pilot(1, "Corp X", "Amigos"), undefined, marks)).toBe("high");
    // O jogador marcado vale mais que a corporação dele, e leva o motivo.
    const alt = { name: "p1", level: "high" as const, note: "CargoScanner" };
    expect(rankPilots([pilot(1, null, "Amigos")], new Map(), [...marks, alt])[0]).toMatchObject({ threat: "high", note: "CargoScanner" });
  });

  it("os perigosos vêm primeiro", () => {
    const map = new Map([stats(1, 10), stats(2, 95), stats(3, 80)].map((entry) => [entry.id, entry]));
    expect(rankPilots([pilot(1), pilot(4), pilot(3), pilot(2)], map, []).map((entry) => entry.id)).toEqual([2, 3, 1, 4]);
  });

  it("limpo só com todo mundo respondido; amigo não precisa de histórico", () => {
    const marks = [{ name: "Amigos", level: "safe" as const, note: "" }];
    const map = new Map([stats(1, 95), stats(2, 50), stats(3, null)].map((entry) => [entry.id, entry]));
    const summary = scanSummary(rankPilots([pilot(1), pilot(2), pilot(3), pilot(4), pilot(5, "Amigos")], map, marks));
    expect([summary.threats.map((entry) => entry.id), summary.missing]).toEqual([[1, 2], 1]);
  });

  it("só uma lista de nomes copiada vira análise", () => {
    expect(copiedPilots("Edinhu\r\nMelion Arandor\r\nKael O'Brien\r\nEdinhu\r\n")).toEqual(["Edinhu", "Melion Arandor", "Kael O'Brien"]);
    // Um nome fora do comum não derruba a lista.
    expect(copiedPilots("-Red-\nDr. Vex\nMira\nTobin Kael\n<estranho>")).toEqual(["-Red-", "Dr. Vex", "Mira", "Tobin Kael"]);
    for (const other of ["", "https://nextpartyapp.com", "Edinhu\nsenha#123", "Oi, tudo bem?", "ab"]) expect(copiedPilots(other)).toEqual([]);
  });

  it("a lista vai e volta em texto, e a importada entra por cima", () => {
    const marks = [
      { name: "PlayerNoob", level: "high" as const, note: "CargoScanner da Corp X" },
      { name: "Corp - Amiga", level: "safe" as const, note: "" },
    ];
    expect(marksToText(marks)).toBe("- PlayerNoob | CargoScanner da Corp X\n+ Corp - Amiga");
    expect(marksFromText(`${marksToText(marks)}\r\nqualquer coisa\n-\n`)).toEqual(marks);
    expect(mergeMarks(marks, [{ name: "playernoob", level: "safe", note: "" }])).toEqual([{ name: "playernoob", level: "safe", note: "" }, marks[1]]);
    expect(marksFromStandings([{ name: "CODE.", standing: -10 }, { name: "Corp", standing: 5 }])).toEqual([
      { name: "CODE.", level: "high", note: "Standing -10" },
      { name: "Corp", level: "safe", note: "Standing +5" },
    ]);
  });

  it("o salvo estragado volta ao padrão", () => {
    expect(readScanSettings("{")).toEqual({ marks: [], detailed: false, seconds: 10 });
    expect(readScanSettings(JSON.stringify({ marks: [null, { name: "X", level: "high" }, { name: 1 }], detailed: 1, seconds: 0 }))).toEqual({
      marks: [{ name: "X", level: "high", note: "" }],
      detailed: false,
      seconds: 0,
    });
  });
});
