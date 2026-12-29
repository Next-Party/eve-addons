import { describe, expect, it } from "vitest";
import { eveSecurity, eveSecurityStep, leftHighSec, minutesSince, newIncidents, routeIncidents, searchNames } from "./eve-watch";

describe("eve-watch", () => {
  it("avisa do incidente novo na rota e de quando ele vira camp, uma vez cada", () => {
    const hop = (system: string, camped?: boolean) => ({
      system,
      security: 0.5,
      kills: 0,
      gates: camped === undefined ? [] : [{ system, security: 0.5, to: "Jita", kills: 1, lastKillAt: "", camped }],
    });
    const quiet = routeIncidents([hop("Tama"), hop("Uedama", false)]);
    const camp = routeIncidents([hop("Tama", true), hop("Uedama", true)]);
    expect(newIncidents(null, camp)).toEqual([]);
    expect(newIncidents(new Set(quiet), camp)).toEqual(["Tama", "Uedama"]);
    // A rota que desviou do camp também avisa, uma vez.
    const dodged = routeIncidents([hop("Tama")], [{ system: "Uedama", security: 0.5, to: "Sivala", kills: 2, lastKillAt: "", camped: true }]);
    expect(newIncidents(new Set(quiet), dodged)).toEqual(["Uedama"]);
    expect(newIncidents(new Set(dodged), dodged)).toEqual([]);
    // O camp que se desfaz não é novidade.
    expect(newIncidents(new Set(camp), quiet)).toEqual([]);
  });

  it("conta o que ficou fora do HighSec só na mais segura entre dois sistemas de HighSec", () => {
    const route = [0.9, 0.45, 0.4, -1, 1].map((security) => ({ security }));
    expect(leftHighSec(route, true)).toBe(2);
    expect(leftHighSec(route, false)).toBe(0);
    expect(leftHighSec(route.slice(0, 4), true)).toBe(0);
    expect(leftHighSec([], true)).toBe(0);
  });

  it("completa o nome: antes quem começa com o texto", () => {
    const systems = { "J-JITA": "0.0", Jitanen: "0.1", Jita: "0.9", Amarr: "0.9" };
    expect(searchNames(systems, "jita", 2).map(([name]) => name)).toEqual(["Jita", "Jitanen"]);
  });

  it("mostra a segurança como o jogo", () => {
    expect([0.949, 0.45, 0.02, 0, -0.28].map(eveSecurity)).toEqual(["0.9", "0.5", "0.1", "0.0", "-0.3"]);
    expect([1, 0.949, 0.45, 0.02, 0, -0.28].map(eveSecurityStep)).toEqual([10, 9, 5, 1, 0, 0]);
  });

  it("conta os minutos desde a última nave destruída", () => {
    const now = Date.parse("2026-12-04T12:00:00Z");
    expect(["2026-12-04T11:29:10Z", "2026-12-04T11:59:30Z", "2026-12-04T12:00:05Z"].map((at) => minutesSince(at, now))).toEqual([30, 0, 0]);
  });
});
