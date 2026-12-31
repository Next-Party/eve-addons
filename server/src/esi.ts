import { type Fetch, readJson, request } from "./http-client.ts";

const BASE = "https://esi.evetech.net/";
/** A data da API que o código entende; subir de propósito, lendo o schema-changelog.yaml da ESI. */
const COMPATIBILITY_DATE = "2026-11-19";
const MAX_BYTES = 8 * 1024 * 1024;
/** A ESI bloqueia o IP de quem insiste depois da recusa, e quem hospeda usa o mesmo IP. */
const PAUSE_MS = 60_000;
/** Nomes por busca: a ESI leva uns 4 s com 100 e passa do nosso prazo com 500. */
const SEARCH_BATCH = 100;

export interface Order {
  is_buy_order: boolean;
  price: number;
  volume_remain: number;
  location_id: number;
}

export interface HistoryDay {
  date: string;
  average: number;
  volume: number;
}

export interface Pilot {
  id: number;
  name: string;
  corporation: string | null;
  alliance: string | null;
}

interface Named {
  id: number;
  name: string;
}

/** A ESI pública do EVE, sem token de ninguém. Falha devolve nulo e fica no log só com o caminho e o motivo. */
export class Esi {
  private readonly fetch: Fetch;
  private readonly now: () => number;
  private readonly log: (message: string) => void;
  private pausedUntil = -Infinity;

  constructor(options: { fetch: Fetch; now?: () => number; log?: (message: string) => void }) {
    this.fetch = options.fetch;
    this.now = options.now ?? Date.now;
    this.log = options.log ?? console.log;
  }

  orders(region: number, typeId: number): Promise<Order[] | null> {
    return this.send<Order[]>(`markets/${region}/orders?order_type=all&type_id=${typeId}`);
  }

  /** Um dia por linha, do mais velho para o mais novo. */
  history(region: number, typeId: number): Promise<HistoryDay[] | null> {
    return this.send<HistoryDay[]>(`markets/${region}/history?type_id=${typeId}`);
  }

  /** Os pilotos com estes nomes exatos, com corporação e aliança. Nome que não é de personagem some. */
  async pilots(names: readonly string[]): Promise<Pilot[] | null> {
    const batches: string[][] = [];
    for (let start = 0; start < names.length; start += SEARCH_BATCH) batches.push(names.slice(start, start + SEARCH_BATCH));
    const found = await Promise.all(batches.map((batch) => this.send<{ characters?: Named[] }>("universe/ids", batch)));
    if (found.includes(null)) return null;
    const characters = new Map(found.flatMap((answer) => answer!.characters ?? []).map(({ id, name }) => [id, name]));
    if (characters.size === 0) return [];
    const affiliations = await this.send<{ character_id: number; corporation_id: number; alliance_id?: number }[]>("characters/affiliation", [...characters.keys()]);
    if (!affiliations) return null;
    const ids = [...new Set(affiliations.flatMap((row) => [row.corporation_id, row.alliance_id ?? 0]))].filter((id) => id > 0);
    const named = ids.length === 0 ? [] : await this.send<Named[]>("universe/names", ids);
    if (!named) return null;
    const organizations = new Map(named.map(({ id, name }) => [id, name]));
    const byId = new Map(affiliations.map((row) => [row.character_id, row]));
    return [...characters].map(([id, name]) => {
      const row = byId.get(id);
      return { id, name, corporation: organizations.get(row?.corporation_id ?? 0) ?? null, alliance: organizations.get(row?.alliance_id ?? 0) ?? null };
    });
  }

  private async send<T>(path: string, body?: unknown): Promise<T | null> {
    if (this.now() < this.pausedUntil) return null;
    try {
      const response = await request(this.fetch, BASE + path, {
        headers: { "X-Compatibility-Date": COMPATIBILITY_DATE, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
        ...(body === undefined ? {} : { method: "POST", body: JSON.stringify(body) }),
      });
      if (response.status === 420 || response.status === 429) this.pausedUntil = this.now() + Math.max(PAUSE_MS, (Number(response.headers.get("retry-after")) || 0) * 1000);
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error(String(response.status));
      }
      return (await readJson(response, MAX_BYTES)) as T;
    } catch (error) {
      this.log(`Falha na ESI em ${path.split("?", 1)[0]}: ${String(error)}`);
      return null;
    }
  }
}
