import type { KeyObject } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { type EveSystem, type GateActivity, type GateWatch, link } from "./gate-watch.ts";
import type { KillFeed } from "./kill-feed.ts";
import { message, type MessageCode } from "./messages.ts";
import type { Scout } from "./scout.ts";
import { type Identity, identify } from "./token.ts";

const MAX_GATES = 20;
/** Paradas de uma rota, com origem e destino. */
const MAX_STOPS = 10;
const MAX_AVOIDED = 50;
/** Até onde um aviso de intel interessa. */
const MAX_JUMPS = 10;
const KILLS_PAGE = 200;
const REQUESTS_PER_MINUTE = 240;
/** O próprio NextParty, para o killfeed das comunidades. */
export const NEXTPARTY = "nextparty";

export interface AppOptions {
  /** Nulo até o mapa carregar. */
  watch(): GateWatch | null;
  feed: Pick<KillFeed, "live" | "page">;
  scout: Pick<Scout, "read">;
  keys: readonly KeyObject[];
  audience: string;
  now?: () => number;
  log?: (message: string) => void;
}

class Refusal extends Error {
  readonly status: number;
  readonly code: MessageCode;

  constructor(status: number, code: MessageCode) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

type Handler = (query: URLSearchParams) => unknown;

/** As rotas do serviço. O token vem só no `Authorization`: cookie nenhum é lido. */
export function createApp(options: AppOptions): (request: IncomingMessage, response: ServerResponse) => Promise<void> {
  const now = options.now ?? Date.now;
  const log = options.log ?? console.error;
  const { feed, scout } = options;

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

  /** Cada rota e os addons que podem pedir. */
  const routes: Record<string, { addons: readonly string[]; handle: Handler }> = {
    "/api/v1/gate-camps": {
      addons: ["eve-gates"],
      handle: () => ({ live: feed.live, gates: (options.watch()?.activity(now()) ?? []).slice(0, MAX_GATES).map(gateDto) }),
    },
    // O intel avisa do que acontece na rota vigiada.
    "/api/v1/route": { addons: ["eve-gates", "eve-intel"], handle: route },
    "/api/v1/nearby": {
      addons: ["eve-intel"],
      handle: (query) => {
        const watch = map();
        const [origin] = findAll(watch, [query.get("system")], "unknown_system");
        return [...watch.nearby(origin!, MAX_JUMPS)].map(([system, jumps]) => ({ system: system.name, jumps }));
      },
    },
    "/api/v1/scout": {
      addons: ["eve-wormholes"],
      handle: async () => {
        const holes = await scout.read();
        if (!holes) throw new Refusal(503, "scout_down");
        return holes;
      },
    },
    "/api/v1/kills": { addons: [NEXTPARTY], handle: (query) => feed.page(Number(query.get("after")) || 0, KILLS_PAGE) },
  };

  const used = new Map<string, number>();
  let minute = 0;
  function limit({ sub }: Identity): void {
    const current = Math.floor(now() / 60_000);
    if (current !== minute) {
      minute = current;
      used.clear();
    }
    const count = (used.get(sub) ?? 0) + 1;
    used.set(sub, count);
    if (count > REQUESTS_PER_MINUTE) throw new Refusal(429, "rate_limited");
  }

  async function answer(request: IncomingMessage): Promise<unknown> {
    const url = new URL(`http://localhost${request.url ?? "/"}`);
    // Só diz que o processo responde: um serviço de fora parado não é motivo para reiniciar este.
    if (url.pathname === "/healthz") return { ok: true, map: options.watch() !== null, live: feed.live };
    const found = Object.hasOwn(routes, url.pathname) ? routes[url.pathname]! : null;
    if (!found || request.method !== "GET") throw new Refusal(404, "not_found");
    const identity = identify(request.headers.authorization, options.keys, options.audience, now());
    if (!identity) throw new Refusal(401, "unauthorized");
    if (!found.addons.includes(identity.addon)) throw new Refusal(404, "not_found");
    limit(identity);
    return found.handle(url.searchParams);
  }

  return async (request, response) => {
    let status = 200;
    let body: unknown;
    try {
      body = await answer(request);
    } catch (error) {
      // Nenhum pedido derruba o serviço: o que não é recusa vira 500, com o motivo só no log.
      const refusal = error instanceof Refusal ? error : new Refusal(500, "internal");
      if (refusal !== error) log(`${request.method} ${request.url?.split("?", 1)[0]}: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
      status = refusal.status;
      body = { code: refusal.code, message: message(refusal.code, request.headers["accept-language"]) };
    }
    response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    response.end(JSON.stringify(body));
  };
}
