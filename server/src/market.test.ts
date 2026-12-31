// @vitest-environment node
import { expect, it } from "vitest";
import { Esi, type Order } from "./esi.ts";
import { Market } from "./market.ts";

const log = () => undefined;

it("o mercado compara as ordens da estação, guarda por 5 minutos e lê cada item uma vez só", async () => {
  let time = 0;
  let calls = 0;
  let down = false;
  const order = (is_buy_order: boolean, price: number, location_id = 60003760): Order => ({ is_buy_order, price, volume_remain: 10, location_id });
  const market = new Market({
    now: () => time,
    log,
    fetch: () => Promise.reject(new Error("fora")),
    esi: {
      orders: (region) => {
        calls += 1;
        return Promise.resolve(down ? null : region === 10000002 ? [order(false, 5), order(false, 4), order(true, 3), order(false, 1, 1)] : []);
      },
      history: () => Promise.resolve(Array.from({ length: 100 }, (_, day) => ({ date: String(day), average: 1, volume: 2, highest: 9 }))),
    },
  });
  const [item] = await Promise.all([market.item(34), market.item(34)]);
  expect(calls).toBe(5);
  expect(item!.hubs[0]).toEqual({ hub: "Jita", sell: 4, sellVolume: 20, buy: 3, buyVolume: 10 });
  expect(item!.hubs[1]).toEqual({ hub: "Amarr", sell: null, sellVolume: 0, buy: null, buyVolume: 0 });
  expect([item!.history.length, item!.history[0]]).toEqual([90, { date: "10", average: 1, volume: 2 }]);
  time = 5 * 60_000;
  down = true;
  expect(await market.item(34)).toBeNull();
  // A fila anda mesmo com as leituras falhando.
  expect(await Promise.all([1, 2, 3, 4, 5].map((id) => market.places(id)))).toEqual([null, null, null, null, null]);
});

it("os lugares juntam as ordens, do mais barato ao mais caro", async () => {
  const sell = (price: number, locationId: number, systemId = 1) => ({ isBuyOrder: false, price, volumeRemain: 5, locationId, systemId });
  const body = { orders: [sell(9, 1), sell(7, 1), sell(8, 2), { ...sell(1, 3), isBuyOrder: true }, sell(1, 4, 99)], systems: { 1: { solarSystemName: "Jita", security: 0.9 } }, stationNames: { 1: "Jita IV" } };
  const market = new Market({ log, esi: new Esi({ fetch, log }), fetch: () => Promise.resolve(Response.json(body)) });
  expect(await market.places(34)).toEqual([
    { place: "Jita IV", system: "Jita", security: 0.9, price: 7, volume: 10 },
    { place: null, system: "Jita", security: 0.9, price: 8, volume: 5 },
  ]);
});

it("os pilotos saem com corporação e aliança; a recusa da CCP para tudo por um minuto", async () => {
  let time = 0;
  let calls = 0;
  let limited = false;
  const esi = new Esi({
    now: () => time,
    log,
    fetch: (url) => {
      calls += 1;
      if (limited) return Promise.resolve(new Response("", { status: 420 }));
      if (url.includes("universe/ids")) return Promise.resolve(Response.json({ characters: [{ id: 1, name: "Vex" }, { id: 2, name: "Mira" }] }));
      if (url.includes("affiliation")) return Promise.resolve(Response.json([{ character_id: 1, corporation_id: 10, alliance_id: 20 }, { character_id: 2, corporation_id: 10 }]));
      return Promise.resolve(Response.json([{ id: 10, name: "Corp" }, { id: 20, name: "Aliança" }]));
    },
  });
  expect(await esi.pilots(["Vex", "Mira", "Ninguém"])).toEqual([{ id: 1, name: "Vex", corporation: "Corp", alliance: "Aliança" }, { id: 2, name: "Mira", corporation: "Corp", alliance: null }]);
  limited = true;
  calls = 0;
  expect(await esi.pilots(["Vex"])).toBeNull();
  expect(await esi.history(1, 2)).toBeNull();
  expect(calls).toBe(1);
  time = 60_000;
  await esi.history(1, 2);
  expect(calls).toBe(2);
});
