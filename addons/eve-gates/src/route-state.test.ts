import type { EveRouteAnswer, EveRouteInput } from "@shared/lib/queries-eve";
import { expect, it } from "vitest";
import { routeState } from "./route-state";

const watched: EveRouteInput = { stops: ["Jita", "Uedama"], highSec: true, avoidCamps: true, wormholes: false, avoid: [] };
const gate = { system: "Uedama", security: 0.5, to: "Sivala", kills: 7, lastKillAt: "2026-12-03T12:00:00Z", camped: true };
const answer: EveRouteAnswer = {
  live: true,
  hops: [
    { system: "Jita", security: 0.9, kills: 0, gates: [] },
    { system: "Uedama", security: 0.5, kills: 7, gates: [gate] },
  ],
};

it("com o serviço respondendo, a rota está ao vivo e marca os alertas", () => {
  const state = routeState(watched, answer, ["Jita", "Longe"], null)!;
  expect(state).toMatchObject({ jumps: 1, live: true, failed: undefined, gates: [gate], intel: ["Jita"] });
  expect(state.systems.map((system) => system.alert)).toEqual(["intel", "camped"]);
});

it("com o serviço fora do ar, a última rota fica, mas nunca como ao vivo", () => {
  expect(routeState(watched, answer, null, "Fora do ar.")).toMatchObject({ jumps: 1, live: false, failed: "Fora do ar.", gates: [gate], intel: [] });
});

it("sem nenhuma resposta ainda, o painel segue com a rota escolhida", () => {
  expect(routeState(watched, undefined, [], "Fora do ar.")).toMatchObject({ stops: watched.stops, live: false, failed: "Fora do ar.", systems: [] });
  expect(routeState(watched, undefined, [], null)).toMatchObject({ failed: "" });
  expect(routeState(null, answer, [], null)).toBeNull();
});
