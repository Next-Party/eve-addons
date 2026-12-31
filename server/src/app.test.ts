// @vitest-environment node
import { generateKeyPairSync, type KeyObject, sign } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app.ts";
import { Events } from "./events.ts";
import { GateWatch } from "./gate-watch.ts";
import type { KillPage } from "./kill-feed.ts";
import { Scout } from "./scout.ts";
import { loadMap } from "./static-data.ts";
import { readKeys } from "./token.ts";

const AUDIENCE = "https://eve.exemplo";
const now = Date.UTC(2026, 11, 3, 12);
const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const other = generateKeyPairSync("ec", { namedCurve: "P-256" });

const map = new GateWatch(
  [{ id: 1, name: "Alfa", security: 0.9 }, { id: 2, name: "Beta", security: 0.4 }, { id: 3, name: "Longe", security: 0 }],
  [{ systemId: 1, toSystemId: 2, x: 0, y: 0, z: 0 }, { systemId: 2, toSystemId: 1, x: 0, y: 0, z: 0 }],
);
map.add({ killmail_id: 1, esi: { killmail_time: new Date(now - 60_000).toISOString(), solar_system_id: 1, victim: { ship_type_id: 587, position: { x: 0, y: 0, z: 0 } } }, zkb: { npc: false } });
const page: KillPage = { live: true, next: 7, more: false, kills: [] };

let watch: GateWatch | null;
let scoutDown: boolean;
let logged: string[];
let server: Server;
let base: string;

beforeEach(async () => {
  watch = map;
  scoutDown = false;
  logged = [];
  const app = createApp({
    watch: () => watch,
    feed: { live: true, page: (after) => ({ ...page, next: Math.max(page.next, after) }) },
    scout: { read: () => Promise.resolve(scoutDown ? null : []) },
    market: { item: () => Promise.resolve(null), places: () => Promise.resolve([]) },
    esi: { pilots: (names) => Promise.resolve(names.map((name, id) => ({ id, name, corporation: null, alliance: null }))) },
    events: new Events(),
    store: () => null,
    keys: [other.publicKey, publicKey],
    audience: AUDIENCE,
    now: () => now,
    log: (line) => logged.push(line),
  });
  server = createServer(app).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(() => {
  server.close();
  server.closeAllConnections();
});

const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
function token(claims: Record<string, unknown> = {}, key: KeyObject = privateKey, alg = "ES256"): string {
  const seconds = now / 1000;
  const body = `${part({ alg, typ: "JWT" })}.${part({ iss: "nextparty", aud: AUDIENCE, sub: "u1", addon: "eve-gates", iat: seconds, exp: seconds + 300, ...claims })}`;
  return `${body}.${sign("sha256", Buffer.from(body), { key, dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
}
const get = (path: string, bearer: string | null = token(), headers: Record<string, string> = {}) => fetch(base + path, { headers: { ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}), ...headers } });

describe("identidade", () => {
  it("aceita só o token do NextParty, com a audiência e o prazo certos", async () => {
    expect((await get("/api/v1/gate-camps")).status).toBe(200);
    const seconds = now / 1000;
    const bad = [
      null,
      "abc",
      "a.b.c",
      token({}, generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey),
      token({}, privateKey, "none"),
      token({ iss: "outro" }),
      token({ aud: "https://outro.exemplo" }),
      token({ iat: seconds - 400, exp: seconds - 60 }),
      token({ exp: seconds + 3600 }),
      token({ iat: seconds + 100 }),
      token({ sub: undefined }),
      `${token().split(".", 1)[0]}.${part({ iss: "nextparty", aud: AUDIENCE, sub: "u2", addon: "eve-gates", iat: seconds, exp: seconds + 300 })}.${token().split(".")[2]}`,
    ];
    for (const bearer of bad) expect((await get("/api/v1/gate-camps", bearer)).status, String(bearer)).toBe(401);
  });

  it("não lê cookie, e aceita as duas chaves durante a troca", async () => {
    expect((await get("/api/v1/gate-camps", null, { Cookie: `token=${token()}` })).status).toBe(401);
    expect((await get("/api/v1/gate-camps", token({}, other.privateKey))).status).toBe(200);
    const spki = (key: KeyObject) => key.export({ type: "spki", format: "der" }).toString("base64");
    expect(readKeys(` ${spki(publicKey)}, ${spki(other.publicKey)} `)).toHaveLength(2);
    expect(() => readKeys("lixo")).toThrow();
  });

  it("cada addon só alcança as rotas dele", async () => {
    const intel = token({ addon: "eve-intel" });
    const statuses = async (bearer: string) => Promise.all(["gate-camps", "route?from=Alfa&to=Beta", "nearby?system=Alfa", "scout", "kills"].map(async (path) => (await get(`/api/v1/${path}`, bearer)).status));
    expect(await statuses(token())).toEqual([200, 200, 404, 404, 404]);
    expect(await statuses(intel)).toEqual([404, 200, 200, 404, 404]);
    expect(await statuses(token({ addon: "eve-wormholes" }))).toEqual([404, 404, 404, 200, 404]);
    expect(await statuses(token({ addon: "nextparty" }))).toEqual([404, 404, 404, 404, 200]);
  });

  it("segura quem pede demais, sem afetar os outros", async () => {
    const mine = token();
    const statuses: number[] = [];
    for (let index = 0; index < 241; index++) statuses.push((await get("/api/v1/gate-camps", mine)).status);
    expect([statuses[239], statuses[240]]).toEqual([200, 429]);
    expect((await get("/api/v1/gate-camps", token({ sub: "u2" }))).status).toBe(200);
  });
});

describe("rotas", () => {
  it("responde nas mesmas formas do NextParty", async () => {
    const gate = { system: "Alfa", security: 0.9, to: "Beta", kills: 1, lastKillAt: "2026-12-03T11:59:00.000Z", camped: false };
    const camps = await get("/api/v1/gate-camps");
    expect(camps.headers.get("cache-control")).toBe("no-store");
    expect(await camps.json()).toEqual({ live: true, gates: [gate] });
    expect(await (await get("/api/v1/route?from=alfa&to=beta&wormholes=true")).json()).toEqual({
      live: true,
      hops: [{ system: "Alfa", security: 0.9, kills: 1, gates: [gate], wormhole: null }, { system: "Beta", security: 0.4, kills: 0, gates: [], wormhole: null }],
      avoided: [],
      wormholesDown: false,
    });
    expect(await (await get("/api/v1/nearby?system=Beta", token({ addon: "eve-intel" }))).json()).toEqual([{ system: "Beta", jumps: 0 }, { system: "Alfa", jumps: 1 }]);
  });

  it("recusa com o código e a frase no idioma pedido", async () => {
    const code = async (query: string) => {
      const response = await get(`/api/v1/route?${query}`);
      return [response.status, ((await response.json()) as { code: string }).code];
    };
    expect(await code("from=Alfa&to=Nada")).toEqual([400, "unknown_system"]);
    expect(await code("from=Alfa&to=Longe")).toEqual([400, "no_path"]);
    expect(await code("from=Alfa&to=Longe&avoid=Beta")).toEqual([400, "no_path_avoiding"]);
    expect(await code("from=Alfa&to=Beta&avoid=Nada")).toEqual([400, "unknown_avoided"]);
    expect(await code(`from=Alfa&to=Beta${"&via=Alfa".repeat(9)}`)).toEqual([400, "too_many_stops"]);
    expect(await code(`from=Alfa&to=Beta${"&avoid=Longe".repeat(51)}`)).toEqual([400, "too_many_avoided"]);
    const english = await get("/api/v1/route?from=Alfa&to=Nada", token(), { "Accept-Language": "en-US" });
    expect(((await english.json()) as { message: string }).message).toBe("System not found in EVE. Check the names.");
  });

  it("sem mapa, a rota pede para tentar de novo e os camps vêm vazios", async () => {
    watch = null;
    expect((await get("/api/v1/route?from=Alfa&to=Beta")).status).toBe(503);
    expect(await (await get("/api/v1/gate-camps")).json()).toEqual({ live: true, gates: [] });
    expect(await (await get("/healthz", null)).json()).toMatchObject({ ok: true, map: false });
  });

  it("EVE-Scout fora do ar: a rota sai sem wormholes e diz isso", async () => {
    scoutDown = true;
    expect(await (await get("/api/v1/route?from=Alfa&to=Beta&wormholes=true")).json()).toMatchObject({ wormholesDown: true });
    expect((await get("/api/v1/scout", token({ addon: "eve-wormholes" }))).status).toBe(503);
  });

  it("mercado e pilotos vêm pelo serviço, com o banco fechado ou não", async () => {
    const market = token({ addon: "eve-market" });
    expect((await get("/api/v1/market/34", market)).status).toBe(503);
    expect(await (await get("/api/v1/market/34/places", market)).json()).toEqual([]);
    expect((await get("/api/v1/market/abc", market)).status).toBe(404);
    const local = (names: unknown, body = JSON.stringify({ names })) =>
      fetch(`${base}/api/v1/local`, { method: "POST", body, headers: { Authorization: `Bearer ${token({ addon: "eve-local" })}` } });
    expect(await (await local([" Vex ", "vex", "Mira", "x", 3])).json()).toMatchObject([{ name: "Vex" }, { name: "Mira" }]);
    const statuses = await Promise.all([local([]), local(Array.from({ length: 501 }, (_, index) => `Piloto ${index}`)), local([], "{"), local([], "[]"), local(["a".repeat(300_000)])]);
    expect(statuses.map(({ status }) => status)).toEqual([400, 400, 400, 400, 413]);
    expect((await get("/api/v1/marks", token({ addon: "eve-local" }))).status).toBe(503);
  });

  it("um erro inesperado vira 500 sem detalhes, e o serviço segue de pé", async () => {
    watch = { activity: () => { throw new Error("segredo interno"); } } as unknown as GateWatch;
    const response = await get("/api/v1/gate-camps");
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("segredo");
    expect(logged[0]).toContain("segredo interno");
    expect((await get("/healthz", null)).status).toBe(200);
    expect((await get("//", null)).status).toBe(404);
  });
});

describe("fontes de fora", () => {
  it("lê o mapa linha por linha", async () => {
    const files: Record<string, string> = {
      mapSolarSystems: '{"solarSystemID":1,"name":{"en":"Alfa"},"securityStatus":0.9}\n{"solarSystemID":2,"name":{"en":"Beta"},"securityStatus":0.4}\n',
      mapStargates: '{"solarSystemID":1,"destination":{"solarSystemID":2},"position":{"x":1,"y":2,"z":3}}',
    };
    const loaded = await loadMap((url) => Promise.resolve(new Response(files[/(\w+)\.jsonl$/.exec(url)![1]!])));
    expect(loaded.route(loaded.find("Alfa")!, loaded.find("Beta")!, false)).toHaveLength(2);
    await expect(loadMap(() => Promise.resolve(new Response("")))).rejects.toThrow("vazios");
  });

  it("o EVE-Scout é lido uma vez a cada 5 minutos, e fora do ar uma vez por minuto", async () => {
    let time = 0;
    let calls = 0;
    let down = false;
    const row = { id: "1", signature_type: "wormhole", wh_type: "Q063", max_ship_size: "large", out_system_name: "Thera", out_signature: "AAA-1", in_system_name: "Alfa", in_signature: "BBB-2", in_system_class: "hs", in_region_name: "Forge", expires_at: "2026-12-03T13:00:00.000Z" };
    const scout = new Scout({
      now: () => time,
      log: () => undefined,
      fetch: () => {
        calls += 1;
        return down ? Promise.reject(new Error("fora")) : Promise.resolve(Response.json([row, { ...row, signature_type: "combat" }]));
      },
    });
    const [first] = await Promise.all([scout.read(), scout.read()]);
    expect([calls, first]).toEqual([1, [{ id: "1", hub: "Thera", hubSignature: "AAA-1", type: "Q063", system: "Alfa", signature: "BBB-2", class: "hs", region: "Forge", maxShip: "large", expiresAt: "2026-12-03T13:00:00.000Z" }]]);
    down = true;
    time += 5 * 60_000;
    expect(await scout.read()).toBeNull();
    time += 59_000;
    await scout.read();
    expect(calls).toBe(2);
  });
});
