import { describe, expect, it } from "vitest";
import { encodeScanAlert, readScanAlert } from "./eve-scan-alert";
import type { EveScanned } from "@shared/lib/eve-threat";

const pilot = (id: number): EveScanned => ({ id, name: "N".repeat(37), corporation: null, alliance: null, threat: "high", stats: null, note: "ã".repeat(80) });

describe("eve-scan-alert", () => {
  it("o maior aviso cabe no canal e chega com a contagem inteira", () => {
    const threats = Array.from({ length: 200 }, (_, id) => pilot(id));
    const alert = readScanAlert(encodeScanAlert("Uedama", threats, 900));
    expect(alert).toEqual({ system: "Uedama", count: 200, total: 900, pilots: threats.slice(0, 30) });
  });

  it("o que vem fora do formato é descartado", () => {
    const send = (pilots: unknown) => readScanAlert(JSON.stringify({ system: 1, count: 1, total: 2, pilots }));
    expect([readScanAlert("{"), readScanAlert("null"), send("x"), send([null, { id: 1, name: "A", threat: "x" }])]).toEqual([null, null, null, null]);
    expect(send([{ id: 1, name: "A", threat: "high", note: {} }])).toMatchObject({ system: null, pilots: [{ name: "A", note: "" }] });
  });
});
