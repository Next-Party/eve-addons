// @vitest-environment node
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type Call, dataRoutes, type Route } from "./data-routes.ts";
import { type EventPage, Events } from "./events.ts";
import type { Refusal } from "./refusal.ts";
import { Store } from "./store.ts";
import type { Community, Identity } from "./token.ts";
import { type Data, exportData, importData } from "./transfer.ts";

const A = randomUUID();
const B = randomUUID();
const ROOM = randomUUID();
const MEMBER: Community = { post: true, moderate: false, roster: false };
const FIT = "[Rifter, Ação]\nDamage Control II";

let folder: string;
let store: Store;
let events: Events;
let routes: Route[];
let now: number;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "eve-dados-"));
  now = Date.UTC(2026, 11, 31, 12);
  store = new Store(join(folder, "a.db"));
  importData(store, {});
  events = new Events({ holdMs: 20 });
  routes = dataRoutes(() => store, events, () => now);
});
afterEach(() => {
  store.close();
  rmSync(folder, { recursive: true, force: true });
});

const person = (name: string, communities: Record<string, Community> = {}, channel: Identity["channel"] = null): Identity => ({
  sub: randomUUID(),
  addon: "eve-intel",
  name,
  communities: new Map(Object.entries(communities)),
  channel,
});

/** Chama a rota como o servidor chama. A recusa volta como o código dela. */
function ask<T = never>(identity: Identity, method: Route["method"], path: string, body: Record<string, unknown> = {}): T {
  const url = new URL(`http://x/api/v1/${path}`);
  const route = routes.find((candidate) => candidate.method === method && candidate.path.test(url.pathname));
  if (!route) throw new Error(`sem rota: ${method} ${path}`);
  const call: Call = { identity, body, query: url.searchParams, params: route.path.exec(url.pathname)!.slice(1) };
  try {
    return route.handle(call) as T;
  } catch (error) {
    const { code } = error as Partial<Refusal>;
    if (!code) throw error;
    return code as T;
  }
}
type Row = { id: string } & Record<string, unknown>;

describe("builds", () => {
  it("as pessoais são só da pessoa; as da comunidade, de quem está nela", () => {
    const ana = person("Ana", { [A]: MEMBER });
    const bia = person("Bia", { [A]: { ...MEMBER, post: false } });
    const mod = person("Mod", { [A]: { ...MEMBER, moderate: true } });
    const out = person("Fora", { [B]: MEMBER });
    const own = ask<Row>(ana, "POST", "fits", { eft: FIT, folder: " PvP " });
    expect(own).toMatchObject({ ship: "Rifter", name: "Ação", author: "Ana", canDelete: true, folder: "PvP", createdAt: "2026-12-31T12:00:00.000Z" });
    const shared = ask<Row>(ana, "POST", `fits/${A}`, { eft: FIT });
    expect(ask<Row[]>(ana, "GET", "fits").map(({ id }) => id)).toEqual([own.id]);
    expect(ask(bia, "GET", "fits")).toEqual([]);
    expect(ask(bia, "GET", `fits/${A}`)).toMatchObject([{ id: shared.id, author: "Ana", canDelete: false }]);
    expect(ask(out, "GET", `fits/${A}`)).toBe("unknown_community");
    expect(ask(bia, "POST", `fits/${A}`, { eft: FIT })).toBe("forbidden");
    expect(ask(ana, "POST", "fits", { eft: "Rifter" })).toBe("bad_fit");
    expect([ask(bia, "DELETE", `fits/${shared.id}`), ask(out, "DELETE", `fits/${shared.id}`), ask(mod, "DELETE", `fits/${own.id}`)]).toEqual(["unknown_fit", "unknown_fit", "unknown_fit"]);
    expect(ask(mod, "PATCH", `fits/${shared.id}`, { folder: "Frota" })).toBeUndefined();
    expect(ask(bia, "GET", `fits/${A}`)).toMatchObject([{ folder: "Frota" }]);
    expect(ask(mod, "DELETE", `fits/${shared.id}`)).toBeUndefined();
    expect(ask(ana, "GET", `fits/${A}`)).toEqual([]);
  });
});

describe("marcas", () => {
  it("marcar de novo troca só a própria, e a comunidade fica sabendo", async () => {
    const ana = person("Ana", { [A]: MEMBER });
    const bia = person("Bia", { [A]: MEMBER, [B]: MEMBER });
    const heard = events.wait(bia, 0, new AbortController().signal);
    expect(ask(ana, "POST", `marks/${A}`, { marks: [{ name: "Ínimigo", note: "gank" }, { name: "ÍNIMIGO" }, null, { name: "Amigo", level: "safe" }] })).toBeUndefined();
    expect((await heard)!.events).toEqual([{ name: "eve.marks.updated", payload: { communityId: A } }]);
    ask(bia, "POST", `marks/${A}`, { marks: [{ name: "ínimigo", note: "outra" }] });
    ask(ana, "POST", `marks/${A}`, { marks: [{ name: "ínimigo", note: "de novo" }] });
    const marks = ask<Row[]>(ana, "GET", "marks");
    expect(marks.map(({ name, level, note, canDelete }) => [name, level, note, canDelete])).toEqual(
      expect.arrayContaining([["Amigo", "safe", "", true], ["ínimigo", "high", "de novo", true], ["ínimigo", "high", "outra", false]]),
    );
    expect(marks).toHaveLength(3);
    expect(ask(ana, "POST", `marks/${A}`, { marks: [] })).toBe("bad_marks");
    expect(ask(ana, "POST", `marks/${B}`, { marks: [{ name: "X" }] })).toBe("unknown_community");
    // Quem saiu da comunidade não mexe nem na própria.
    const mine = marks.find(({ canDelete }) => canDelete)!;
    expect(ask({ ...ana, communities: new Map() }, "DELETE", `marks/${mine.id}`)).toBe("unknown_mark");
    expect(ask(ana, "DELETE", `marks/${mine.id}`)).toBeUndefined();
  });

  it("passou do teto, nada entra", () => {
    const ana = person("Ana", { [A]: MEMBER });
    const batch = (start: number) => ({ marks: Array.from({ length: 500 }, (_, index) => ({ name: `P${start + index}` })) });
    for (const start of [0, 500, 1000, 1500]) expect(ask(ana, "POST", `marks/${A}`, batch(start))).toBeUndefined();
    expect(ask(ana, "POST", `marks/${A}`, batch(1900))).toBe("too_many_marks");
    expect(ask<Row[]>(ana, "GET", "marks")).toHaveLength(2000);
  });
});

describe("mapa da sala", () => {
  it("vê quem vê a sala, mexe quem escreve nela, e o que fechou some", () => {
    const ana = person("Ana", {}, { id: ROOM, write: true });
    const bia = person("Bia", {}, { id: ROOM, write: false });
    const link = ask<Row>(ana, "POST", `map/${ROOM}`, { from: "J123456", to: "", signature: "abc-123", type: "k162", hours: 16 });
    expect(link).toMatchObject({ from: "J123456", signature: "ABC-123", type: "K162", mass: 0, expiresAt: "2027-01-01T04:00:00.000Z" });
    expect(ask(bia, "GET", `map/${ROOM}`)).toEqual([link]);
    expect(ask(bia, "POST", `map/${ROOM}`, { from: "Jita" })).toBe("forbidden");
    expect(ask(person("Fora"), "GET", `map/${ROOM}`)).toBe("unknown_channel");
    expect(ask(ana, "GET", `map/${randomUUID()}`)).toBe("unknown_channel");
    expect(ask(ana, "POST", `map/${ROOM}`, { from: " " })).toBe("no_origin");
    expect(ask(ana, "PATCH", `map/${ROOM}/${link.id}`, { to: "Jita", mass: 2, endOfLife: true })).toMatchObject({ to: "Jita", mass: 2, expiresAt: "2026-12-31T16:00:00.000Z" });
    now += 5 * 60 * 60_000;
    expect(ask(ana, "GET", `map/${ROOM}`)).toEqual([]);
    ask(ana, "POST", `map/${ROOM}`, { from: "Jita" });
    expect(store.count("links")).toBe(1);
  });
});

describe("redes e avisos", () => {
  it("entrar, aceitar, promover, tirar e apagar", () => {
    const [ana, bia, caio] = [person("Ana"), person("Bia"), person("Caio")];
    expect(ask(ana, "POST", "networks", { name: "ab" })).toBe("bad_network_name");
    const { id } = ask<Row>(ana, "POST", "networks", { name: "Frota ÇÃ", public: true });
    expect(ask(bia, "GET", "networks/search?q=çã")).toEqual([{ id, name: "Frota ÇÃ", approval: true, members: 1, joined: false }]);
    expect(ask(bia, "POST", `networks/${id}/join`)).toMatchObject({ pending: true, role: "member", requests: 0 });
    expect(ask(bia, "GET", `networks/${id}`)).toMatchObject({ inviteCode: null, members: [] });
    expect(ask(bia, "POST", `networks/${id}/members/${bia.sub}/approve`)).toBe("unknown_network");
    expect(ask<Row[]>(ana, "GET", "networks")[0]).toMatchObject({ requests: 1, members: 1, active: true });
    expect(ask(ana, "POST", `networks/${id}/members/${bia.sub}/approve`)).toBeUndefined();
    expect(ask(ana, "POST", `networks/${id}/members/${bia.sub}/approve`)).toBe("unknown_request");
    expect(ask(bia, "POST", `networks/${id}/invite`)).toBe("moderators_only");
    expect(ask(bia, "PATCH", `networks/${id}`, { name: "Minha" })).toBe("owner_updates");
    ask(ana, "PATCH", `networks/${id}`, { approval: false, public: false });
    expect(ask(caio, "POST", `networks/${id}/join`)).toBe("unknown_network");
    const { inviteCode } = ask<{ inviteCode: string }>(ana, "GET", `networks/${id}`);
    ask(ana, "POST", `networks/${id}/invite`);
    expect(ask(caio, "POST", `networks/join/${inviteCode}`)).toBe("bad_invite");
    const fresh = ask<{ inviteCode: string }>(ana, "GET", `networks/${id}`).inviteCode;
    expect(ask(caio, "POST", `networks/join/${fresh.toUpperCase()}`)).toMatchObject({ pending: false });
    expect(ask(bia, "DELETE", `networks/${id}/members/${caio.sub}`)).toBe("moderators_remove");
    expect(ask(bia, "PUT", `networks/${id}/members/${caio.sub}/role`, { moderator: true })).toBe("unknown_network");
    expect(ask(ana, "PUT", `networks/${id}/members/${bia.sub}/role`, { moderator: true })).toBeUndefined();
    expect(ask(bia, "DELETE", `networks/${id}/members/${caio.sub}`)).toBeUndefined();
    expect(ask(bia, "DELETE", `networks/${id}/members/${ana.sub}`)).toBe("owner_stays");
    expect(ask(bia, "DELETE", `networks/${id}`)).toBe("owner_deletes");
    expect(ask(ana, "DELETE", `networks/${id}`)).toBeUndefined();
    expect(store.count("members")).toBe(0);
  });

  it("o aviso chega uma vez a cada um, só a quem ouve", async () => {
    const roster = { ...MEMBER, roster: true };
    const [ana, bia, caio, dora] = [person("Ana", { [A]: roster }), person("Bia"), person("Caio"), person("Dora", { [A]: roster })];
    const [first, second] = ["Um só", "Dois dois"].map((name) => ask<Row>(ana, "POST", "networks", { name, public: true, approval: false }).id);
    for (const id of [first, second]) ask(bia, "POST", `networks/${id}/join`);
    ask(caio, "POST", `networks/${first}/join`);
    ask(caio, "PUT", `networks/${first}/active`, { active: false });
    const closed = new AbortController().signal;
    const start = (await events.wait(ana, null, closed))!.next;
    const heard = async (who: Identity) => ((await events.wait(who, start, closed)) as EventPage).events.map(({ payload }) => payload as { network: string | null; text: string; id: string });

    expect(ask(ana, "POST", "alert", { networks: [first, second], guild: false, text: "Socorro", system: "Tama" })).toBeUndefined();
    expect(await heard(bia)).toMatchObject([{ network: "Um só", text: "Socorro", from: "Ana", system: "Tama", channels: [], scan: null }]);
    expect([await heard(caio), await heard(dora)]).toEqual([[], []]);
    expect(ask(ana, "POST", "alert", { guild: true, channels: ["Intel"], text: "Oi" })).toBeUndefined();
    expect(await heard(dora)).toMatchObject([{ network: null, channels: ["Intel"] }]);

    expect(ask(ana, "POST", "alert", { guild: true })).toBe("empty_alert");
    expect(ask(ana, "POST", "alert", { networks: [], guild: false, text: "Oi" })).toBe("no_targets");
    expect(ask(ana, "POST", "alert", { guild: true, text: "Oi" })).toBe("no_channel");
    expect(ask(bia, "POST", "alert", { guild: true, channels: ["Intel"], text: "Oi" })).toBe("no_roster");
    expect(ask(dora, "POST", "alert", { networks: [first], guild: false, text: "Oi" })).toBe("no_network_heard");
  });

  it("quem espera recebe na hora; sem nada, volta vazio; páginas demais são recusadas", async () => {
    const ana = person("Ana", { [A]: MEMBER });
    const closed = new AbortController();
    const waiting = Array.from({ length: 16 }, () => events.wait(ana, Date.now() + 60_000, closed.signal));
    expect(events.wait(ana, Date.now() + 60_000, closed.signal)).toBeNull();
    expect(events.wait(person("Bia"), Date.now() + 60_000, closed.signal)).not.toBeNull();
    closed.abort();
    expect((await Promise.all(waiting)).every((page) => page!.events.length === 0)).toBe(true);
    expect((await events.wait(ana, Date.now() + 60_000, new AbortController().signal))!.events).toEqual([]);
  });
});

describe("os dados inteiros", () => {
  const user = randomUUID();
  const network = randomUUID();
  const data = {
    people: [{ id: user, name: "Ana" }],
    fits: [{ id: randomUUID(), communityId: null, userId: user, ship: "Rifter", name: "Ação", eft: FIT, folder: "", createdAt: 1798718400123 }],
    marks: [{ id: randomUUID(), communityId: A, userId: user, name: "ÍNIMIGO", note: "", hostile: true }],
    links: [{ id: randomUUID(), channelId: ROOM, from: "J1", to: "", signature: "", type: "", mass: 2, createdAt: 1, expiresAt: 2 }],
    networks: [{ id: network, name: "Rede", ownerId: user, public: false, approval: true, inviteCode: "abcdefghjk", createdAt: 3 }],
    members: [{ networkId: network, userId: user, role: 2, pending: false, active: false, joinedAt: 4 }],
  } satisfies Data;
  const open = (name: string) => new Store(join(folder, name));

  it("entram uma vez, tudo ou nada, e saem iguais, também da cópia", () => {
    const next = open("b.db");
    const previous = store;
    store = next;
    expect(ask(person("Ana"), "GET", "fits")).toBe("data_loading");
    const orphan = { ...data, members: [{ ...data.members[0]!, networkId: randomUUID() }] };
    expect(() => importData(next, orphan)).toThrow();
    expect(() => importData(next, { ...data, fits: [{ ...data.fits[0]!, createdAt: undefined }] } as unknown as Data)).toThrow();
    expect([next.ready, next.count("people")]).toEqual([false, 0]);
    expect(importData(next, data)).toEqual({ people: 1, fits: 1, marks: 1, links: 1, networks: 1, members: 1 });
    expect(exportData(next)).toEqual(data);
    expect(() => importData(next, {})).toThrow("já recebeu");
    next.backup(join(folder, "backup", "c.db"));
    next.backup(join(folder, "backup", "c.db"));
    const copy = open("backup/c.db");
    expect([copy.ready, exportData(copy)]).toEqual([true, data]);
    copy.close();
    previous.close();
  });

  it("diz de quem tem dados, entrega os de uma pessoa e apaga os de quem saiu", () => {
    store.run("DELETE FROM meta");
    importData(store, data);
    expect(store.owners()).toEqual({ users: [user], communities: [A], channels: [ROOM] });
    expect(store.person(user)).toMatchObject({ fits: [{ eft: FIT, createdAt: "2026-12-31T12:00:00.123Z" }], marks: [{ hostile: true }], networks: [{ name: "Rede", active: false }] });
    store.forget({ users: [], communities: [A], channels: [ROOM] });
    expect(store.owners()).toEqual({ users: [user], communities: [], channels: [] });
    store.forget({ users: [user], communities: [], channels: [] });
    expect(exportData(store)).toEqual({ people: [], fits: [], marks: [], links: [], networks: [], members: [] });
  });
});
