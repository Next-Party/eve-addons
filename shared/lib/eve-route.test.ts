import { describe, expect, it } from "vitest";
import { addAvoided, addRouteStop, canRemoveRouteStop, MAX_AVOIDED, MAX_ROUTE_STOPS, readRouteOptions, readWatchedRoute, removeRouteStop, routeFromStops, routeStopLabel, setRouteStop } from "./eve-route";

const DEFAULTS = { avoidCamps: true, wormholes: false, avoid: [] };

describe("readWatchedRoute", () => {
  it("lê a rota guardada e recusa o que veio estragado", () => {
    expect(readWatchedRoute(JSON.stringify({ stops: ["Jita", "Amarr"], highSec: false }))).toEqual({ stops: ["Jita", "Amarr"], highSec: false, ...DEFAULTS });
    expect(readWatchedRoute(JSON.stringify({ stops: ["Jita", "Amarr"] }))).toEqual({ stops: ["Jita", "Amarr"], highSec: true, ...DEFAULTS });
    for (const raw of [null, "{estragado", "[]", JSON.stringify({ stops: ["Jita"] }), JSON.stringify({ stops: ["Jita", ""] })]) expect(readWatchedRoute(raw)).toBeNull();
  });
});

describe("opções da rota", () => {
  it("lê as guardadas e troca o estragado pelo padrão", () => {
    const saved = { avoidCamps: false, wormholes: true, avoid: ["Uedama"] };
    expect(readRouteOptions(JSON.stringify(saved))).toEqual(saved);
    expect(readRouteOptions(JSON.stringify({ avoid: ["Uedama", 3, ""] }))).toEqual({ ...DEFAULTS, avoid: ["Uedama"] });
    for (const raw of [null, "{estragado", JSON.stringify({ avoid: "Uedama" })]) expect(readRouteOptions(raw)).toEqual(DEFAULTS);
  });

  it("a lista a evitar não repete nem passa do limite", () => {
    expect(addAvoided(["Uedama"], " Sivala ")).toEqual(["Uedama", "Sivala"]);
    expect(addAvoided(["Uedama"], "uedama")).toEqual(["Uedama"]);
    expect(addAvoided(["Uedama"], " ")).toEqual(["Uedama"]);
    const full = Array.from({ length: MAX_AVOIDED }, (_, index) => `S${index}`);
    expect(addAvoided(full, "Uedama")).toEqual(full);
  });
});

describe("paradas da rota", () => {
  it("a parada nova entra antes do destino, até o limite da API", () => {
    expect(addRouteStop(["Jita", "Amarr"])).toEqual(["Jita", "", "Amarr"]);
    expect(addRouteStop(["Jita", "Perimeter", "Amarr"])).toEqual(["Jita", "Perimeter", "", "Amarr"]);
    const full = Array.from({ length: MAX_ROUTE_STOPS }, (_, index) => `S${index}`);
    expect(addRouteStop(full)).toEqual(full);
  });

  it("tira a parada e o destino, mas nunca a origem nem abaixo de dois sistemas", () => {
    expect(removeRouteStop(["Jita", "Perimeter", "Amarr"], 1)).toEqual(["Jita", "Amarr"]);
    expect(removeRouteStop(["Jita", "Perimeter", "Amarr"], 2)).toEqual(["Jita", "Perimeter"]);
    expect(removeRouteStop(["Jita", "Perimeter", "Amarr"], 0)).toEqual(["Jita", "Perimeter", "Amarr"]);
    expect(removeRouteStop(["Jita", "Amarr"], 1)).toEqual(["Jita", "Amarr"]);
    expect(canRemoveRouteStop(["Jita", "Perimeter", "Amarr"], 3)).toBe(false);
  });

  it("troca só o campo digitado", () => {
    expect(setRouteStop(["Jita", "", "Amarr"], 1, "Urlen")).toEqual(["Jita", "Urlen", "Amarr"]);
  });

  it("a rota só fica pronta com todos os sistemas, sem espaços em volta", () => {
    expect(routeFromStops([" Jita ", "Amarr"], false, DEFAULTS)).toEqual({ stops: ["Jita", "Amarr"], highSec: false, ...DEFAULTS });
    expect(routeFromStops(["Jita", " ", "Amarr"], true, DEFAULTS)).toBeNull();
    expect(routeFromStops(["Jita"], true, DEFAULTS)).toBeNull();
  });

  it("dá o nome de cada campo pela posição", () => {
    expect([0, 1, 2].map((index) => routeStopLabel(index, 3))).toEqual(["eve.routeFrom", "eve.routeVia", "eve.routeTo"]);
    expect(routeStopLabel(1, 2)).toBe("eve.routeTo");
  });
});
