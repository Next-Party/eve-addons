// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { GateWatch } from "./gate-watch.ts";
import { KillFeed, trimKillmail } from "./kill-feed.ts";

let folder: string;
let now: number;
let asked: string[];
let answers: Map<string, () => Response>;
let watch: GateWatch;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "kill-feed-"));
  now = Date.UTC(2026, 11, 3, 12);
  asked = [];
  answers = new Map();
  watch = new GateWatch([{ id: 1, name: "Alfa", security: 0.9 }], []);
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const mail = (id: number, minutesAgo = 1) => ({
  killmail_id: id,
  esi: {
    killmail_time: new Date(now - minutesAgo * 60_000).toISOString(),
    solar_system_id: 1,
    victim: { ship_type_id: 587, corporation_id: 10, position: { x: 1, y: 2, z: 3 }, items: [1, 2, 3] },
    attackers: [{ corporation_id: 20, damage_done: 5 }, { corporation_id: 20, damage_done: 6 }, { corporation_id: 21, alliance_id: 30 }],
  },
  zkb: { npc: false, totalValue: 1000, hash: "x" },
});
const reply = (name: string | number, body: unknown, init?: ResponseInit) => answers.set(String(name), () => new Response(typeof body === "string" ? body : JSON.stringify(body), init));
const feed = () =>
  new KillFeed({
    fetch: (url) => {
      const name = /ephemeral\/(\w+)\.json$/.exec(url)![1]!;
      asked.push(name);
      return Promise.resolve(answers.get(name)?.() ?? new Response(null, { status: 404 }));
    },
    pauseFile: join(folder, "pause.json"),
    now: () => now,
    wait: () => Promise.resolve(),
    log: () => undefined,
  });

it("lê do ponto de partida até o 404 e continua de onde parou", async () => {
  reply("sequence", { sequence: 1002 });
  reply(1000, mail(1));
  reply(1002, mail(2));
  const reader = feed();
  expect(reader.live).toBe(false);
  await reader.runOnce(watch);
  // Volta mil mortes, pula os buracos e só para depois da última.
  expect([asked[0], asked[1], asked.at(-1)]).toEqual(["sequence", "2", "1003"]);
  expect(reader.live).toBe(true);
  expect(watch.killsBySystem(now).get(1)).toBe(2);

  asked = [];
  reply(1003, mail(3));
  await reader.runOnce(watch);
  expect(asked).toEqual(["1003", "1004"]);
  now += 2 * 60_000;
  expect(reader.live).toBe(false);
});

it("recusado pelo zKillboard, para e não volta antes da hora, nem depois de reiniciar", async () => {
  reply("sequence", "", { status: 429, headers: { "Retry-After": "600" } });
  await feed().runOnce(watch);
  expect(asked).toEqual(["sequence"]);
  now += 600_000;
  await feed().runOnce(watch);
  expect(asked).toEqual(["sequence"]);
  now += 31_000;
  await feed().runOnce(watch);
  expect(asked).toEqual(["sequence", "sequence"]);
});

it("um minuto sem morte nova: lê o ponto de partida de novo e pula o buraco", async () => {
  reply("sequence", { sequence: 1 });
  reply(1, mail(1));
  const reader = feed();
  for (let run = 0; run < 7; run++) await reader.runOnce(watch);
  asked = [];
  reply("sequence", { sequence: 5 });
  reply(5, mail(5));
  await reader.runOnce(watch);
  expect(asked).toEqual(["sequence", "2", "3", "4", "5", "6"]);
});

it("morte ilegível é pulada; conexão perdida é tentada de novo", async () => {
  reply("sequence", { sequence: 3 });
  reply(1, "{ quebrado");
  reply(2, { killmail_id: 2 });
  let broken = true;
  answers.set("3", () => (broken ? new Response(new ReadableStream({ start: (body) => body.error(new Error("caiu")) })) : new Response(JSON.stringify(mail(3)))));
  const reader = feed();
  await expect(reader.runOnce(watch)).rejects.toThrow("caiu");
  expect(reader.live).toBe(false);
  broken = false;
  await reader.runOnce(watch);
  expect(reader.page(0, 10).kills.map((kill) => kill.sequence)).toEqual([3]);
});

it("entrega as mortes em páginas, e as velhas saem", async () => {
  reply("sequence", { sequence: 3 });
  for (const id of [1, 2, 3]) reply(id, mail(id, id === 1 ? 59 : 1));
  const reader = feed();
  await reader.runOnce(watch);
  expect(reader.page(0, 2)).toMatchObject({ live: true, next: 2, more: true, kills: [{ sequence: 1 }, { sequence: 2 }] });
  expect(reader.page(2, 2)).toMatchObject({ next: 3, more: false, kills: [{ sequence: 3 }] });
  // Depois de um recomeço o serviço sabe menos que quem pergunta: o cursor não volta.
  expect(reader.page(99, 2)).toMatchObject({ next: 99, more: false, kills: [] });
  now += 2 * 60_000;
  await reader.runOnce(watch);
  expect(reader.page(0, 10).kills.map((kill) => kill.sequence)).toEqual([2, 3]);
});

it("guarda só o que é usado de cada morte", () => {
  expect(trimKillmail(mail(1))!.esi.attackers).toEqual([{ corporation_id: 20 }, { corporation_id: 21, alliance_id: 30 }]);
  expect(JSON.stringify(trimKillmail(mail(1)))).not.toContain("items");
  for (const bad of [null, {}, [], { killmail_id: 1, esi: null }]) expect(trimKillmail(bad)).toBeNull();
});
