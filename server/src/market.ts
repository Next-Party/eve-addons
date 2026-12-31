import type { Esi } from "./esi.ts";
import { type Fetch, readJson, request } from "./http-client.ts";

const FRESH_MS = 5 * 60_000;
/** Itens guardados: o mais antigo sai. */
const MAX_CACHED = 200;
/** Leituras de fora ao mesmo tempo: cada uma pode trazer alguns MB, e o serviço tem pouca memória. */
const MAX_LOADING = 2;
const HISTORY_DAYS = 90;
const MAX_PLACES = 100;

/** O PLEX tem um mercado só, do jogo inteiro. */
const PLEX = 44992;
const HUBS = [
  { hub: "Jita", region: 10000002, station: 60003760 },
  { hub: "Amarr", region: 10000043, station: 60008494 },
  { hub: "Dodixie", region: 10000032, station: 60011866 },
  { hub: "Rens", region: 10000030, station: 60004588 },
  { hub: "Hek", region: 10000042, station: 60005686 },
] as const;
const PLEX_HUBS = [{ hub: "PLEX", region: 19000001, station: null }] as const;

export interface MarketItem {
  hubs: { hub: string; sell: number | null; sellVolume: number; buy: number | null; buyVolume: number }[];
  history: { date: string; average: number; volume: number }[];
}

/** Um lugar que vende o item, no preço mais barato dele; `place` nulo é estrutura de jogadores sem nome público. */
export interface MarketPlace {
  place: string | null;
  system: string;
  security: number;
  price: number;
  volume: number;
}

interface TycoonOrders {
  orders: { isBuyOrder: boolean; price: number; volumeRemain: number; locationId: number; systemId: number }[];
  systems: Record<string, { solarSystemName: string; security: number }>;
  stationNames: Record<string, string>;
}

/** Os preços de um item, com 5 minutos de cache e um pedido por item de cada vez. Nulo quando a fonte não responde. */
export class Market {
  private readonly esi: Pick<Esi, "orders" | "history">;
  private readonly fetch: Fetch;
  private readonly now: () => number;
  private readonly log: (message: string) => void;
  private readonly cache = new Map<string, { value: unknown; until: number }>();
  private readonly pending = new Map<string, Promise<unknown>>();
  private readonly queue: (() => void)[] = [];
  private loading = 0;

  constructor(options: { esi: Pick<Esi, "orders" | "history">; fetch: Fetch; now?: () => number; log?: (message: string) => void }) {
    this.esi = options.esi;
    this.fetch = options.fetch;
    this.now = options.now ?? Date.now;
    this.log = options.log ?? console.log;
  }

  /** Os cinco centros de comércio e o histórico do primeiro, pela ESI. */
  item(typeId: number): Promise<MarketItem | null> {
    return this.read(`item:${typeId}`, async () => {
      const places = typeId === PLEX ? PLEX_HUBS : HUBS;
      const [days, ...orders] = await Promise.all([this.esi.history(places[0].region, typeId), ...places.map(({ region }) => this.esi.orders(region, typeId))]);
      if (!days || orders.includes(null)) return null;
      const hubs = places.map(({ hub, station }, index) => {
        // Só as ordens da própria estação: é onde as pessoas comparam preço.
        const here = orders[index]!.filter((order) => station === null || order.location_id === station);
        const sells = here.filter((order) => !order.is_buy_order);
        const buys = here.filter((order) => order.is_buy_order);
        return { hub, sell: best(sells, Math.min), sellVolume: volume(sells), buy: best(buys, Math.max), buyVolume: volume(buys) };
      });
      return { hubs, history: days.slice(-HISTORY_DAYS).map(({ date, average, volume: traded }) => ({ date, average, volume: traded })) };
    });
  }

  /** Onde comprar em todo o jogo, do mais barato ao mais caro. Pelo EVE Tycoon, que junta as regiões. */
  places(typeId: number): Promise<MarketPlace[] | null> {
    return this.read(`places:${typeId}`, async () => {
      const response = await request(this.fetch, `https://evetycoon.com/api/v1/market/orders/${typeId}`);
      if (!response.ok) throw new Error(String(response.status));
      const all = (await readJson(response, 8 * 1024 * 1024)) as TycoonOrders;
      const places = new Map<number, MarketPlace>();
      for (const order of all.orders) {
        const system = all.systems[order.systemId];
        if (order.isBuyOrder || !system) continue;
        const place = places.get(order.locationId);
        if (place) {
          place.price = Math.min(place.price, order.price);
          place.volume += order.volumeRemain;
        } else {
          places.set(order.locationId, { place: all.stationNames[order.locationId] ?? null, system: system.solarSystemName, security: system.security, price: order.price, volume: order.volumeRemain });
        }
      }
      return [...places.values()].sort((a, b) => a.price - b.price).slice(0, MAX_PLACES);
    });
  }

  private read<T>(key: string, load: () => Promise<T | null>): Promise<T | null> {
    const cached = this.cache.get(key);
    if (cached && this.now() < cached.until) return Promise.resolve(cached.value as T);
    let pending = this.pending.get(key) as Promise<T | null> | undefined;
    if (!pending) {
      pending = this.load(key, load).finally(() => this.pending.delete(key));
      this.pending.set(key, pending);
    }
    return pending;
  }

  private async load<T>(key: string, load: () => Promise<T | null>): Promise<T | null> {
    if (this.loading >= MAX_LOADING) await new Promise<void>((resolve) => this.queue.push(resolve));
    else this.loading += 1;
    try {
      const value = await load();
      this.cache.delete(key);
      if (value !== null) this.cache.set(key, { value, until: this.now() + FRESH_MS });
      if (this.cache.size > MAX_CACHED) this.cache.delete(this.cache.keys().next().value!);
      return value;
    } catch (error) {
      this.log(`Falha ao ler o mercado (${key}): ${String(error)}`);
      return null;
    } finally {
      // Passa a vaga a quem espera; sem ninguém, ela volta.
      const next = this.queue.shift();
      if (next) next();
      else this.loading -= 1;
    }
  }
}

const best = (orders: readonly { price: number }[], pick: (a: number, b: number) => number) => (orders.length === 0 ? null : orders.map(({ price }) => price).reduce((a, b) => pick(a, b)));
const volume = (orders: readonly { volume_remain: number }[]) => orders.reduce((sum, order) => sum + order.volume_remain, 0);
