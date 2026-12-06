import { describe, expect, it } from "vitest";
import { validateManifest } from "./manifest";

const valid = {
  id: "eve-x",
  name: "EVE: x",
  game: "eve-online",
  description: "Um addon de teste.",
  version: "1.0.0",
  interface: "interface.html",
  panels: [{ id: "x", name: "X", url: "x.html", width: 300, position: { x: 0.5, y: 0.1 } }],
  background: "background.html",
  permissions: ["overlay"],
  theme: "eve",
};

describe("validateManifest", () => {
  it("aceita o manifesto completo", () => {
    expect(validateManifest(valid).ok).toBe(true);
  });

  it("recusa permissão desconhecida, painel sem overlay e endereço que sai da origem", () => {
    const result = validateManifest({ ...valid, permissions: ["game.memory"], interface: "javascript:alert(1)", background: "//outro.host/x" });
    expect(result.ok).toBe(false);
    expect(result.ok ? [] : result.errors).toEqual([
      "interface: https, http local ou caminho relativo",
      "background: https, http local ou caminho relativo",
      'permissions[0]: "game.memory" não existe',
      'permissions: quem tem painéis precisa pedir "overlay"',
    ]);
  });

  it("recusa campo desconhecido e posição fora da tela", () => {
    const result = validateManifest({ ...valid, extra: 1, panels: [{ ...valid.panels[0], position: { x: 2, y: 0 } }] });
    expect(result.ok ? [] : result.errors).toEqual(["extra: campo desconhecido", "panels[0].position: { x, y } entre 0 e 1"]);
  });
});
