import { describe, expect, it } from "vitest";
import { inAlertRange, intelAge, intelChannelChoices, matchSystem, muteIntelSystem, parsePilots, readIntel, routeAhead, shownIntelReports, toggleIntelChannel, useEveIntel } from "./eve-intel";

const NEARBY = [
  { system: "1DQ1-A", jumps: 0 },
  { system: "T5ZI-S", jumps: 1 },
  { system: "8QT-H4", jumps: 2 },
  { system: "8QT-XX", jumps: 3 },
  { system: "New Caldari", jumps: 4 },
];

const minute = 60_000;

describe("intelAge", () => {
  it("novo não mostra a idade; depois sobe de degrau em degrau", () => {
    expect([0, 4.9, 5, 9, 10, 29, 30, 44, 45, 59].map((minutes) => intelAge(0, minutes * minute))).toEqual([null, null, 5, 5, 10, 10, 30, 30, 45, 45]);
  });
});

describe("matchSystem", () => {
  it("acha o nome inteiro, com espaço, marcado pelo jogo ou abreviado", () => {
    expect(matchSystem("Fulano  T5ZI-S* Loki", NEARBY)?.system).toBe("T5ZI-S");
    expect(matchSystem("new caldari +5", NEARBY)?.system).toBe("New Caldari");
    expect(matchSystem("1dq sabre", NEARBY)?.system).toBe("1DQ1-A");
  });

  it("fica com o mais perto e não adivinha abreviação ambígua", () => {
    expect(matchSystem("T5ZI-S > 1DQ1-A", NEARBY)?.system).toBe("1DQ1-A");
    expect(matchSystem("8QT gang", NEARBY)).toBeNull();
  });

  it("ignora sistema limpo, pergunta e texto comum", () => {
    for (const text of ["T5ZI-S clr", "1DQ1-A status?", "T5ZI-S?", "alguém viu a frota", "20 pessoas"]) expect(matchSystem(text, NEARBY)).toBeNull();
  });
});

it("limpo encerra o aviso do sistema, sem contar pergunta", () => {
  const line = (text: string) => ({ channel: "Intel", time: text, speaker: "Batedor", text });
  const [cleared] = readIntel([line("T5ZI-S clr")], NEARBY, 5, 1);
  expect(cleared).toMatchObject({ system: "T5ZI-S", clear: true });
  expect(readIntel([line("T5ZI-S clr?")], NEARBY, 5, 1)).toEqual([]);
  const store = useEveIntel.getState();
  store.addReports(readIntel([line("T5ZI-S Loki")], NEARBY, 5, 1), 1);
  store.addReports([cleared!], 2);
  expect(useEveIntel.getState().reports.map((report) => [report.system, report.clear === true])).toEqual([["T5ZI-S", true]]);
});

it("readIntel corta o que está longe, sem trocar a abreviação ambígua pelo mais perto", () => {
  const line = (text: string) => ({ channel: "Intel", time: "t", speaker: "Batedor", text });
  const reports = readIntel([line("T5ZI-S Loki"), line("New Caldari Loki"), line("8QT Loki")], NEARBY, 2, 1);
  expect(reports.map((report) => [report.system, report.jumps])).toEqual([["T5ZI-S", 1]]);
});

it("na rota, o aviso vale a qualquer distância, e o que já passou não", () => {
  const line = (text: string) => ({ channel: "Intel", time: "t", speaker: "Batedor", text });
  const hops = ["Akeva", "T5ZI-S", "Sivala", "Uedama", "Jita"].map((system) => ({ system }));
  const ahead = routeAhead(hops, "Sivala");
  expect(ahead).toEqual([{ system: "Sivala", jumps: 0 }, { system: "Uedama", jumps: 1 }, { system: "Jita", jumps: 2 }]);
  const reports = readIntel([line("Uedama gate camp"), line("Akeva Loki"), line("New Caldari Loki")], NEARBY, 0, 1, ahead);
  expect(reports.map((report) => [report.system, report.jumps])).toEqual([["Uedama", 1]]);
  expect(routeAhead(hops, null)).toHaveLength(5);
});

it("parsePilots lê a lista de membros e a conversa copiada", () => {
  expect(parsePilots("Chribba\r\nCCP Alfa\r\nChribba\r\n\r\n[ 2026.12.03 05:00:00 ] EVE System > Channel changed\r\n[ 2026.12.03 05:00:01 ] Outro Piloto > oi > tudo")).toEqual([
    "Chribba",
    "CCP Alfa",
    "Outro Piloto",
  ]);
});

it("entende o jeito que o Gank-Intel escreve", () => {
  const near = ["Vaankalen", "Amarr", "Sarum Prime", "Uedama", "Kamio"].map((system, jumps) => ({ system, jumps: jumps + 1 }));
  const found = (text: string) => matchSystem(text, near)?.system ?? null;
  expect(found("Vaankalen :: Vandanian Order fr nv")).toBe("Vaankalen");
  expect(found("Princess Bomberina Maller in Amarr")).toBe("Amarr");
  expect(found("Sarum Prime  Princess Bomberina (smartbomb maller)")).toBe("Sarum Prime");
  expect(found("Kamio :: Maybe 20 gankers NV, not FR")).toBe("Kamio");
  expect(found("Uedama :: Local clear, guess they logged")).toBeNull();
});

describe("inAlertRange", () => {
  const around = { nearby: [{ system: "Jita", jumps: 0 }, { system: "Perimeter", jumps: 1 }, { system: "Uedama", jumps: 6 }], ahead: [{ system: "Hatakani", jumps: 8 }] };

  it("qualquer distância, sem sistema ou sem saber onde a pessoa está: passa", () => {
    expect(inAlertRange("Tama", 0, around)).toBe(true);
    expect(inAlertRange("", 3, around)).toBe(true);
    expect(inAlertRange("Tama", 3, { nearby: [], ahead: [] })).toBe(true);
  });

  it("só até o alcance, mas a rota passa sempre e o longe demais para o mapa não", () => {
    expect(inAlertRange("perimeter", 3, around)).toBe(true);
    expect(inAlertRange("Uedama", 3, around)).toBe(false);
    expect(inAlertRange("Uedama", 10, around)).toBe(true);
    expect(inAlertRange("Hatakani", 3, around)).toBe(true);
    expect(inAlertRange("Tama", 10, around)).toBe(false);
  });
});

describe("ajustes do intel", () => {
  it("lista os canais com log e os escolhidos, sem repetir, em ordem", () => {
    expect(intelChannelChoices(["Intel.B", "Intel.A"], ["Intel.C", "Intel.A"])).toEqual(["Intel.A", "Intel.B", "Intel.C"]);
  });

  it("marca e desmarca o canal", () => {
    expect(toggleIntelChannel(["A"], "B")).toEqual(["A", "B"]);
    expect(toggleIntelChannel(["A", "B"], "A")).toEqual(["B"]);
  });

  it("silencia o sistema digitado uma vez só, sem espaço em volta e sem diferença de maiúsculas", () => {
    expect(muteIntelSystem(["Jita"], "  Amarr ")).toEqual(["Jita", "Amarr"]);
    expect(muteIntelSystem(["Jita"], "jita")).toEqual(["Jita"]);
    expect(muteIntelSystem(["Jita"], "   ")).toEqual(["Jita"]);
  });

  it("o painel tira os limpo se pedido e corta na quantidade", () => {
    const reports = [{ id: "1" }, { id: "2", clear: true }, { id: "3" }, { id: "4" }];
    expect(shownIntelReports(reports, true, 3).map(({ id }) => id)).toEqual(["1", "2", "3"]);
    expect(shownIntelReports(reports, false, 3).map(({ id }) => id)).toEqual(["1", "3", "4"]);
    expect(shownIntelReports(reports, false, 0)).toEqual([]);
  });
});
