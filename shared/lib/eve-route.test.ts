import { describe, expect, it } from "vitest";
import { addRouteStop, canRemoveRouteStop, MAX_ROUTE_STOPS, readWatchedRoute, removeRouteStop, routeFromStops, routeStopLabel, setRouteStop } from "./eve-route";

describe("readWatchedRoute", () => {
  it("lê a rota guardada e recusa o que veio estragado", () => {
    expect(readWatchedRoute(JSON.stringify({ stops: ["Jita", "Amarr"], highSec: false }))).toEqual({ stops: ["Jita", "Amarr"], highSec: false });
    expect(readWatchedRoute(JSON.stringify({ stops: ["Jita", "Amarr"] }))).toEqual({ stops: ["Jita", "Amarr"], highSec: true });
    for (const raw of [null, "{estragado", "[]", JSON.stringify({ stops: ["Jita"] }), JSON.stringify({ stops: ["Jita", ""] })]) expect(readWatchedRoute(raw)).toBeNull();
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
    expect(routeFromStops([" Jita ", "Amarr"], false)).toEqual({ stops: ["Jita", "Amarr"], highSec: false });
    expect(routeFromStops(["Jita", " ", "Amarr"], true)).toBeNull();
    expect(routeFromStops(["Jita"], true)).toBeNull();
  });

  it("dá o nome de cada campo pela posição", () => {
    expect([0, 1, 2].map((index) => routeStopLabel(index, 3))).toEqual(["eve.routeFrom", "eve.routeVia", "eve.routeTo"]);
    expect(routeStopLabel(1, 2)).toBe("eve.routeTo");
  });
});
