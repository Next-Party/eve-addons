import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchEvePilot, readDetails, readStats } from "./eve-zkillboard";

const NOW = new Date("2026-12-03T00:00:00Z");
const pilot = (shipsDestroyed: number, shipsLost: number, soloKills: number, avgGangSize: number, dangerRatio: number, month: object, topShips: object[] = []) =>
  readStats(1, { shipsDestroyed, shipsLost, soloKills, avgGangSize, dangerRatio, months: { x: month }, topShips }, NOW);

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("eve-zkillboard", () => {
  // Números de pilotos reais.
  it("quem caça agora é perigoso, e quem parou não", () => {
    const hunter = pilot(209, 160, 77, 2.7, 49, { year: 2026, month: 10, shipsDestroyed: 76 }, [{ groupID: 963 }]).danger!;
    expect(hunter).toBeGreaterThanOrEqual(70);
    expect(hunter).toBeLessThanOrEqual(85);
    // 81% no zKillboard, sem nada desde 2024 e sempre em grupo grande.
    const retired = pilot(2414, 199, 19, 23.8, 81, { year: 2024, month: 1, shipsDestroyed: 3 }).danger!;
    expect(retired).toBeGreaterThanOrEqual(40);
    expect(retired).toBeLessThanOrEqual(59);
    // Parado há 3 meses: não fica vermelho.
    expect(pilot(30491, 5521, 8751, 4.9, 80, { year: 2026, month: 9, shipsDestroyed: 76 }).danger).toBe(59);
    expect(pilot(0, 11, 0, 0, 0, { year: 2019, month: 10, shipsLost: 1 }).danger).toBeLessThanOrEqual(10);
  });

  it("os tipos de nave vêm do mais perigoso", () => {
    const ships = [{ groupID: 832 }, { groupID: 25 }, { groupID: 833 }];
    expect(pilot(50, 5, 1, 9, 70, { year: 2026, month: 12, shipsDestroyed: 5 }, ships).roles).toEqual(["Recon", "Cyno", "Logi"]);
  });

  it("os detalhes trazem naves, sistemas e o horário", () => {
    const details = readDetails({
      topShips: [
        { shipTypeID: 587, kills: 1, losses: 0 },
        { shipTypeID: 17709, kills: 9, losses: 2 },
      ],
      topLists: [
        { type: "shipType", values: [{ shipName: "Omen" }] },
        { type: "solarSystem", values: [{ solarSystemName: "Siseide" }] },
      ],
      activity: { max: 9, "0": { "22": 5, "23": 4 }, "3": { "1": 6, "12": 3 }, days: ["Sun"] },
    });
    expect(details).toEqual({
      ships: [
        { typeId: 17709, kills: 9, losses: 2 },
        { typeId: 587, kills: 1, losses: 0 },
      ],
      systems: ["Siseide"],
      // Das 22h à 1h: a janela vira o dia.
      activeFrom: 22,
    });
  });

  it.each([[[]], [null], [{ months: [], topShips: null, avgGangSize: 0 }]])("quem nunca apareceu fica sem nota: %j", (row) => {
    expect(readStats(1, row, NOW)).toMatchObject({ danger: null, roles: [] });
    expect(readDetails(row).activeFrom).toBeNull();
  });

  it("pede com intervalo e para depois de uma recusa", async () => {
    vi.useFakeTimers({ now: NOW });
    const asked: number[] = [];
    let status = 200;
    vi.stubGlobal("fetch", () => {
      asked.push(Date.now() - NOW.getTime());
      return Promise.resolve(new Response("[]", { status }));
    });
    const three = Promise.all([1, 2, 3].map(fetchEvePilot));
    await vi.advanceTimersByTimeAsync(1_000);
    await three;
    expect(asked).toEqual([0, 125, 250]);

    status = 429;
    const ask = async () => {
      const result = fetchEvePilot(4).then(() => "ok", (error: Error) => error.message);
      await vi.advanceTimersByTimeAsync(200);
      return result;
    };
    expect(await ask()).toBe("zkillboard_429");
    expect(await ask()).toBe("zkillboard_paused");
    expect(asked).toHaveLength(4);
    status = 200;
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(await ask()).toBe("ok");
  });
});
