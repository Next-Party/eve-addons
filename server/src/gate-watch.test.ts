// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { type GateKill, GateWatch, link, NO_RULES, type RouteRules } from "./gate-watch.ts";

const now = Date.UTC(2026, 11, 3, 12);
let watch: GateWatch;

beforeEach(() => {
  // Alfa – Baixa – Delta (2 saltos por baixa segurança) e Alfa – Beta – Gama – Delta (3, toda em alta).
  const names: [string, number][] = [["Alfa", 0.9], ["Baixa", 0.4], ["Beta", 0.45], ["Gama", 0.8], ["Delta", 1], ["J100001", -1]];
  const links: [number, number][] = [[1, 2], [2, 5], [1, 3], [3, 4], [4, 5]];
  // Cada portão a 1 milhão de km do centro vezes o id do destino.
  const gate = (systemId: number, toSystemId: number) => ({ systemId, toSystemId, x: toSystemId * 1e9, y: 0, z: 0 });
  watch = new GateWatch(names.map(([name, security], index) => ({ id: index + 1, name, security })), links.flatMap(([a, b]) => [gate(a, b), gate(b, a)]));
});

function kill(id: number, system: number, x: number, minutesAgo: number, ship = 587, npc = false): void {
  const mail: GateKill = {
    killmail_id: id,
    esi: { killmail_time: new Date(now - minutesAgo * 60_000).toISOString(), solar_system_id: system, victim: { ship_type_id: ship, position: { x, y: 0, z: 0 } } },
    zkb: { npc },
  };
  watch.add(mail);
}

const at = (name: string) => watch.find(name)!;
const names = (from: string, to: string, safest: boolean, rules: Partial<RouteRules> = {}) => watch.route(at(from), at(to), safest, { ...NO_RULES, ...rules })?.map((system) => system.name);
const camped = (...links: [number, number][]) => ({ camped: new Set(links.flatMap(([a, b]) => [link(a, b), link(b, a)])) });

describe("camps", () => {
  it("duas naves no mesmo portão em meia hora é camp", () => {
    kill(1, 1, 2e9 + 50_000, 5);
    kill(2, 1, 2e9 - 50_000, 20);
    kill(3, 1, 3e9, 5); // Uma só na meia hora: movimento, sem camp.
    kill(4, 1, 3e9, 45);
    expect(watch.activity(now).map((gate) => [gate.to.name, gate.kills, gate.camped])).toEqual([["Baixa", 2, true], ["Beta", 2, false]]);
  });

  it("cápsula, NPC, repetido e longe do portão não contam como camp", () => {
    kill(1, 1, 2e9, 5);
    kill(1, 1, 2e9, 5);
    kill(2, 1, 2e9, 5, 670);
    kill(3, 1, 2e9, 5, 587, true);
    kill(4, 1, 2e9 + 200_000, 5);
    expect(watch.activity(now).map((gate) => [gate.kills, gate.camped])).toEqual([[1, false]]);
    expect(watch.killsBySystem(now).get(1)).toBe(2);
  });

  it("a morte de mais de uma hora sai da memória", () => {
    kill(1, 1, 2e9, 61);
    kill(2, 1, 2e9, 59);
    watch.prune(now);
    expect(watch.killsBySystem(now).get(1)).toBe(1);
  });
});

describe("rota", () => {
  it("mais curta e mais segura", () => {
    expect(names("alfa", " Delta ", false)).toEqual(["Alfa", "Baixa", "Delta"]);
    expect(names("Alfa", "Delta", true)).toEqual(["Alfa", "Beta", "Gama", "Delta"]);
    expect(names("Alfa", "Baixa", true)).toEqual(["Alfa", "Baixa"]);
    expect(names("Baixa", "Delta", true)).toEqual(["Baixa", "Delta"]);
    expect(names("Alfa", "Alfa", false)).toEqual(["Alfa"]);
    expect(names("Alfa", "J100001", false)).toBeUndefined();
  });

  it("desvia do camp enquanto houver outro caminho", () => {
    expect(names("Alfa", "Delta", false, camped([2, 5]))).toEqual(["Alfa", "Beta", "Gama", "Delta"]);
    // Só a ligação com camp conta: o sistema segue aberto por outro portão.
    expect(names("Alfa", "Baixa", false, camped([2, 5]))).toEqual(["Alfa", "Baixa"]);
    expect(names("Alfa", "Delta", false, camped([2, 5], [1, 3]))).toEqual(["Alfa", "Baixa", "Delta"]);
    // A mais segura não sai do HighSec para fugir de um camp.
    expect(names("Alfa", "Delta", true, camped([3, 4]))).toEqual(["Alfa", "Beta", "Gama", "Delta"]);
  });

  it("o plano diz de que camps desviou", () => {
    kill(1, 2, 5e9, 5);
    kill(2, 2, 5e9, 10); // Camp em Baixa, no portão para Delta.
    kill(3, 1, 3e9, 5); // Movimento em Alfa, sem camp.
    const stops = [at("Alfa"), at("Delta")];
    const plan = watch.plan(stops, false, true, NO_RULES, now)!;
    expect(plan.route.map((system) => system.name)).toEqual(["Alfa", "Beta", "Gama", "Delta"]);
    expect(plan.avoided.map((gate) => [gate.system.name, gate.to.name])).toEqual([["Baixa", "Delta"]]);

    // Sem pedir o desvio, ou sem ter por onde, passa pelo camp e não diz que desviou.
    for (const direct of [watch.plan(stops, false, false, NO_RULES, now)!, watch.plan(stops, false, true, { ...NO_RULES, avoid: new Set([3]) }, now)!]) {
      expect(direct.route.map((system) => system.name)).toEqual(["Alfa", "Baixa", "Delta"]);
      expect(direct.avoided).toEqual([]);
    }

    // De volta pelo mesmo portão, o camp vale igual; na mais segura, o caminho direto nem passava por ele.
    expect(watch.plan([...stops].reverse(), false, true, NO_RULES, now)!.avoided).toHaveLength(1);
    expect(watch.plan(stops, true, true, NO_RULES, now)!.avoided).toEqual([]);
  });

  it("nunca entra no sistema a evitar", () => {
    expect(names("Alfa", "Delta", false, { avoid: new Set([2]) })).toEqual(["Alfa", "Beta", "Gama", "Delta"]);
    expect(names("Alfa", "Delta", false, { avoid: new Set([2, 4]) })).toBeUndefined();
  });

  it("usa os wormholes abertos nos dois sentidos", () => {
    const hole = (system: string, signature: string, hours: number) => ({ hub: "J100001", hubSignature: `HUB-${signature}`, type: "Q063", system, signature, maxShip: "large", expiresAt: new Date(now + hours * 3_600_000).toISOString() });
    const holes = watch.holes([hole("Alfa", "AAA", 1), hole("Alfa", "BBB", 5), hole("Gama", "CCC", 3), hole("Delta", "DDD", -1), hole("Longe", "EEE", 3)], now);
    expect(names("Alfa", "Gama", false, { holes, avoid: new Set([3]) })).toEqual(["Alfa", "J100001", "Gama"]);
    expect(names("J100001", "Delta", true, { holes })).toEqual(["J100001", "Gama", "Delta"]);
    expect(holes.size).toBe(4);
    // De dois iguais, o que fecha por último; a assinatura é a do lado de quem entra.
    expect([holes.get(link(1, 6))!.signature, holes.get(link(6, 1))!.signature]).toEqual(["BBB", "HUB-BBB"]);
    // Entre sistemas já ligados por stargate, vale o stargate.
    expect(watch.holes([{ ...hole("Beta", "FFF", 3), hub: "Alfa" }], now).size).toBe(0);
  });
});

it("sistemas próximos trazem a distância e param no limite", () => {
  expect(Object.fromEntries([...watch.nearby(at("Baixa"), 2)].map(([system, jumps]) => [system.name, jumps]))).toEqual({ Baixa: 0, Alfa: 1, Delta: 1, Beta: 2, Gama: 2 });
});
