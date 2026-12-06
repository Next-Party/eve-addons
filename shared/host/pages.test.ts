import { describe, expect, it } from "vitest";
import { isFor } from "./pages";

describe("isFor", () => {
  it("entrega à página certa: interface, fundo, todos os painéis ou um painel", () => {
    const panel = { role: "panel", panel: "route" } as const;
    expect(isFor("panels", panel)).toBe(true);
    expect(isFor("route", panel)).toBe(true);
    expect(isFor("alerts", panel)).toBe(false);
    expect(isFor("interface", panel)).toBe(false);
    expect(isFor("background", { role: "background", panel: null })).toBe(true);
    expect(isFor("panels", { role: "interface", panel: null })).toBe(false);
  });
});
