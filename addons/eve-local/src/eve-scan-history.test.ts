import { describe, expect, it } from "vitest";
import { addScan, type EveScanRecord, fillScan, readScans } from "./eve-scan-history";
import type { EveScanned, EveThreat } from "@shared/lib/eve-threat";

const pilot = (id: number, danger: number | null, threat: EveThreat = "unknown"): EveScanned => ({
  id,
  name: `P${id}`,
  corporation: null,
  alliance: null,
  threat,
  stats: danger === null ? null : { id, kills: 1, losses: 1, danger, roles: [] },
  note: "",
});
const scan = (at: number, ...pilots: EveScanned[]): EveScanRecord => ({ at, system: null, pilots });

describe("eve-scan-history", () => {
  it("a análise fica como saiu: só entra a resposta que faltava", () => {
    const old = scan(1, pilot(1, 10, "low"));
    const scans = addScan([old], scan(2, pilot(1, 10, "low"), pilot(2, null)));
    // O 1 foi marcado depois; o 2 só respondeu agora.
    expect(fillScan(scans, [pilot(1, 99, "high"), pilot(2, 80, "high")])).toEqual([scan(2, pilot(1, 10, "low"), pilot(2, 80, "high")), old]);
    expect(fillScan(scans, [pilot(1, 99, "high"), pilot(2, null, "high")])).toBe(scans);
  });

  it("as mais velhas saem quando não cabem", () => {
    const crowd = (at: number) => scan(at, ...Array.from({ length: 4000 }, (_, id) => pilot(id, null)));
    const scans = [1, 2, 3].reduce<readonly EveScanRecord[]>((all, at) => addScan(all, crowd(at)), []);
    expect(scans.map(({ at }) => at)).toEqual([3, 2]);
  });

  it("o salvo estragado é pulado", () => {
    const good = scan(1, pilot(1, 10, "low"));
    expect(readScans("{")).toEqual([]);
    expect(readScans(JSON.stringify([null, { at: 1 }, { ...good, pilots: [{ id: 1 }] }, { ...good, at: 1e99 }, good]))).toEqual([good]);
  });
});
