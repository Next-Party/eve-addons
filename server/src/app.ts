import type { KeyObject } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { type EveSystem, type GateActivity, type GateWatch, link } from "./gate-watch.ts";
import type { KillFeed } from "./kill-feed.ts";
import type { Esi } from "./esi.ts";
import type { Events } from "./events.ts";
import { type Call, dataRoutes, type Route } from "./data-routes.ts";
import type { Market } from "./market.ts";
import { message, type MessageCode } from "./messages.ts";
import { Refusal } from "./refusal.ts";
import type { Scout } from "./scout.ts";
import type { Store } from "./store.ts";
import { identify, readId } from "./token.ts";

const MAX_GATES = 20;
/** Paradas de uma rota, com origem e destino. */
const MAX_STOPS = 10;
const MAX_AVOIDED = 50;
/** Até onde um aviso de intel interessa. */
const MAX_JUMPS = 10;
const KILLS_PAGE = 200;
const REQUESTS_PER_MINUTE = 240;
/** O que grava, e o que pergunta à CCP. */
const COSTLY_PER_MINUTE = 60;
/** 500 marcas com motivo cabem. */
const MAX_BODY = 256 * 1024;
const MAX_PILOTS = 500;
/** O próprio NextParty, para o killfeed das comunidades. */
export const NEXTPARTY = "nextparty";

export interface AppOptions {
  /** Nulo até o mapa carregar. */
  watch(): GateWatch | null;
  feed: Pick<KillFeed, "live" | "page">;
  scout: Pick<Scout, "read">;
  market: Pick<Market, "item" | "places">;
  esi: Pick<Esi, "pilots">;
  events: Pick<Events, "publish" | "wait">;
  /** Nulo se o banco não abriu: as rotas que só leem de fora seguem. */
  store(): Store | null;
  keys: readonly KeyObject[];
  audience: string;
  now?: () => number;
  log?: (message: string) => void;
}

/** Só para quem precisa saber que a pessoa desistiu de esperar. */
type Handle = (call: Call, closed: AbortSignal) => unknown;

/** O corpo em JSON, com teto; sem corpo, vazio. */
async function readBody(request: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY) throw new Refusal(413, "too_large");
    chunks.push(chunk);
  }
  if (size === 0) return {};
  let body: unknown;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new Refusal(400, "bad_request");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw new Refusal(400, "bad_request");
  return body as Record<string, unknown>;
}

/** As rotas do serviço. O token vem só no `Authorization`: cookie nenhum é lido. */
export function createApp(options: AppOptions): (request: IncomingMessage, response: ServerResponse) => Promise<void> {
  const now = options.now ?? Date.now;
  const log = options.log ?? console.error;
  const { feed, scout, market, esi, events } = options;

  const map = (): GateWatch => {
    const watch = options.watch();
    if (!watch) throw new Refusal(503, "map_loading");
    return watch;
  };

  const gateDto = (gate: GateActivity) => ({
    system: gate.system.name,
    security: gate.system.security,
    to: gate.to.name,
    kills: gate.kills,
    lastKillAt: new Date(gate.lastKillAt).toISOString(),
    camped: gate.camped,
  });

  function findAll(watch: GateWatch, names: readonly (string | null)[], unknown: MessageCode): EveSystem[] {
    return names.map((name) => {
      const system = watch.find(name);
      if (!system) throw new Refusal(400, unknown);
      return system;
    });
  }

  async function route(query: URLSearchParams) {
    const watch = map();
    const names = [query.get("from"), ...query.getAll("via"), query.get("to")];
    if (names.length > MAX_STOPS) throw new Refusal(400, "too_many_stops");
    const stops = findAll(watch, names, "unknown_system");
    const avoidNames = query.getAll("avoid");
    if (avoidNames.length > MAX_AVOIDED) throw new Refusal(400, "too_many_avoided");
    // O sistema escolhido como parada vale mais que a lista a evitar.
    const avoid = new Set(findAll(watch, avoidNames, "unknown_avoided").filter((system) => !stops.includes(system)).map((system) => system.id));

    const scouted = query.get("wormholes") === "true" ? await scout.read() : [];
    const at = now();
    const holes = watch.holes(scouted ?? [], at);
    const plan = watch.plan(stops, query.get("highSec") === "true", query.get("avoidCamps") === "true", { camped: new Set(), avoid, holes }, at);
    if (!plan) throw new Refusal(400, avoid.size > 0 ? "no_path_avoiding" : "no_path");

    const active = watch.activity(at);
    const kills = watch.killsBySystem(at);
    return {
      live: feed.live,
      hops: plan.route.map((system, index) => {
        const previous = plan.route[index - 1];
        const next = plan.route[index + 1];
        return {
          system: system.name,
          security: system.security,
          kills: kills.get(system.id) ?? 0,
          // Só os portões que a rota usa: o de chegada e o de saída de cada sistema.
          gates: active.filter((gate) => gate.system === system && (gate.to === previous || gate.to === next)).map(gateDto),
          wormhole: (previous && holes.get(link(previous.id, system.id))) ?? null,
        };
      }),
      avoided: plan.avoided.map(gateDto),
      wormholesDown: scouted === null,
    };
  }

  const store = (): Store => {
    const open = options.store();
    if (!open?.ready) throw new Refusal(503, "data_loading");
    return open;
  };

  function nearby({ query }: Call) {
    const watch = map();
    const [origin] = findAll(watch, [query.get("system")], "unknown_system");
    return [...watch.nearby(origin!, MAX_JUMPS)].map(([system, jumps]) => ({ system: system.name, jumps }));
  }

  /** O que vem de fora; nulo é a fonte que não respondeu. */
  const from = async <T>(source: Promise<T | null>, down: MessageCode): Promise<T> => {
    const answer = await source;
    if (answer === null) throw new Refusal(503, down);
    return answer;
  };

  function pilots({ body }: Call) {
    const names = new Map<string, string>();
    for (const value of Array.isArray(body.names) ? (body.names as unknown[]) : []) {
      const name = typeof value === "string" ? value.trim() : "";
      if (name.length >= 3 && name.length <= 37 && !names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
    }
    if (names.size === 0 || names.size > MAX_PILOTS) throw new Refusal(400, "bad_pilots");
    return from(esi.pilots([...names.values()]), "eve_down");
  }

  async function wait({ identity, query }: Call, closed: AbortSignal) {
    const after = query.get("after");
    const page = events.wait(identity, after === null ? null : Number(after) || 0, closed);
    if (!page) throw new Refusal(429, "rate_limited");
    return page;
  }

  /** Cada rota e os addons que podem pedir. As do próprio NextParty: o killfeed, a exclusão e a exportação da conta. */
  const get = (path: string, addons: readonly string[], handle: Handle) => ({ method: "GET", path: new RegExp(`^/api/v1/${path}$`), addons, handle });
  const post = (path: string, addons: readonly string[], handle: Handle) => ({ ...get(path, addons, handle), method: "POST" });
  const ids = (value: unknown) => (Array.isArray(value) ? value.map(readId).filter((id) => id !== null) : []);
  const routes: (Omit<Route, "method" | "handle"> & { method: string; handle: Handle })[] = [
    get("gate-camps", ["eve-gates"], () => ({ live: feed.live, gates: (options.watch()?.activity(now()) ?? []).slice(0, MAX_GATES).map(gateDto) })),
    // O intel avisa do que acontece na rota vigiada.
    get("route", ["eve-gates", "eve-intel"], ({ query }) => route(query)),
    get("nearby", ["eve-intel"], nearby),
    get("scout", ["eve-wormholes"], () => from(scout.read(), "scout_down")),
    get("market/(\\d{1,9})", ["eve-market"], ({ params }) => from(market.item(Number(params[0])), "eve_down")),
    get("market/(\\d{1,9})/places", ["eve-market"], ({ params }) => from(market.places(Number(params[0])), "eve_down")),
    post("local", ["eve-local"], pilots),
    get("events", ["eve-intel", "eve-local"], wait),
    get("kills", [NEXTPARTY], ({ query }) => feed.page(Number(query.get("after")) || 0, KILLS_PAGE)),
    get("owners", [NEXTPARTY], () => store().owners()),
    post("forget", [NEXTPARTY], ({ body }) => store().forget({ users: ids(body.users), communities: ids(body.communities), channels: ids(body.channels) })),
    get("people/([0-9a-fA-F-]{32,36})", [NEXTPARTY], ({ params }) => store().person(readId(params[0]) ?? "")),
    ...dataRoutes(options.store, events, now),
  ];
  const COSTLY = /^\/api\/v1\/(market|local)\b/;

  const used = new Map<string, number>();
  let minute = 0;
  function limit(key: string, most: number): void {
    const current = Math.floor(now() / 60_000);
    if (current !== minute) {
      minute = current;
      used.clear();
    }
    const count = (used.get(key) ?? 0) + 1;
    used.set(key, count);
    if (count > most) throw new Refusal(429, "rate_limited");
  }

  async function answer(request: IncomingMessage, closed: AbortSignal): Promise<unknown> {
    const url = new URL(`http://localhost${request.url ?? "/"}`);
    // Só diz que o processo responde: um serviço de fora parado não é motivo para reiniciar este.
    if (url.pathname === "/healthz") return { ok: true, map: options.watch() !== null, live: feed.live };
    const matching = routes.filter(({ path }) => path.test(url.pathname));
    if (matching.length === 0) throw new Refusal(404, "not_found");
    const identity = identify(request.headers.authorization, options.keys, options.audience, now());
    if (!identity) throw new Refusal(401, "unauthorized");
    const found = matching.find(({ method, addons }) => method === request.method && addons.includes(identity.addon));
    if (!found) throw new Refusal(404, "not_found");
    limit(identity.sub, REQUESTS_PER_MINUTE);
    const writes = found.method !== "GET";
    if (identity.addon !== NEXTPARTY && (writes || COSTLY.test(url.pathname))) limit(`${identity.sub} caro`, COSTLY_PER_MINUTE);
    const params = found.path.exec(url.pathname)!.slice(1);
    return found.handle({ identity, query: url.searchParams, body: writes ? await readBody(request) : {}, params }, closed);
  }

  return async (request, response) => {
    let status = 200;
    let body: unknown;
    const closed = new AbortController();
    response.once("close", () => closed.abort());
    try {
      body = await answer(request, closed.signal);
      if (body === undefined) status = 204;
    } catch (error) {
      // Nenhum pedido derruba o serviço: o que não é recusa vira 500, com o motivo só no log.
      const refusal = error instanceof Refusal ? error : new Refusal(500, "internal");
      if (refusal !== error) log(`${request.method} ${request.url?.split("?", 1)[0]}: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
      status = refusal.status;
      body = { code: refusal.code, message: message(refusal.code, request.headers["accept-language"]) };
    }
    if (response.destroyed) return;
    // O resto de um corpo recusado não segura a conexão.
    if (!request.complete) response.setHeader("Connection", "close");
    if (status === 204) {
      response.writeHead(204, { "Cache-Control": "no-store" }).end();
      return;
    }
    response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    response.end(JSON.stringify(body));
  };
}
