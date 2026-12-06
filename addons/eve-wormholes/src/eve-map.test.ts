import { describe, expect, it } from "vitest";
import { buildChains, type EveMapNode } from "./eve-map";
import { findWormhole, WORMHOLES } from "./eve-wormholes";

const link = (id: string, from: string, to: string) => ({ id, from, to, signature: "", type: "", mass: 0, expiresAt: "" });
const text = (node: EveMapNode): string => `${node.system || "?"}${node.exits.length ? `(${node.exits.map((exit) => text(exit.node)).join(" ")})` : ""}`;

describe("buildChains", () => {
  it("monta a árvore a partir da ponta, sem diferenciar maiúsculas", () => {
    expect(buildChains([link("2", "j2", "Jita"), link("1", "J1", "J2"), link("3", "J1", ""), link("4", "Outro", "J9")]).map(text)).toEqual(["J1(J2(Jita) ?)", "Outro(J9)"]);
  });

  it("um círculo aparece uma vez e não trava", () => {
    expect(buildChains([link("1", "A", "B"), link("2", "B", "C"), link("3", "C", "A")]).map(text)).toEqual(["A(B(C(A)))"]);
  });
});

it("a tabela de wormholes acha pelo código digitado", () => {
  expect(Object.keys(WORMHOLES)).toHaveLength(100);
  expect(findWormhole(" h121 ")?.[0]).toBe("C1");
  expect(findWormhole("K162")).toBeNull();
  expect(findWormhole("toString")).toBeNull();
});
