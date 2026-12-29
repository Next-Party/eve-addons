import type { ScoutedHole } from "./gate-watch.ts";
import { type Fetch, readJson, request } from "./http-client.ts";

const SIGNATURES = "https://api.eve-scout.com/v2/public/signatures";
const FRESH_MS = 5 * 60_000;
/** A rota vigiada pergunta a cada 15 s: fora do ar, só tenta de novo daqui a um minuto. */
const RETRY_MS = 60_000;

/** Um wormhole de Thera ou Turnur (`hub`) até `system`. `class`: hs, ls, ns ou c1 a c13. */
export interface ScoutHole extends ScoutedHole {
  id: string;
  class: string;
  region: string;
}

interface Row {
  id: string;
  signature_type?: string;
  wh_type?: string;
  max_ship_size?: string;
  out_system_name?: string;
  out_signature?: string;
  in_system_name?: string;
  in_signature?: string;
  in_system_class?: string;
  in_region_name?: string;
  expires_at: string;
}

/** Os wormholes de Thera e Turnur que o EVE-Scout mapeia, com 5 minutos de cache e um pedido por vez. */
export class Scout {
  private readonly fetch: Fetch;
  private readonly now: () => number;
  private readonly log: (message: string) => void;
  private cached: ScoutHole[] | null = null;
  private until = -Infinity;
  private pending: Promise<ScoutHole[] | null> | null = null;

  constructor(options: { fetch: Fetch; now?: () => number; log?: (message: string) => void }) {
    this.fetch = options.fetch;
    this.now = options.now ?? Date.now;
    this.log = options.log ?? console.log;
  }

  /** Nulo quando o EVE-Scout não responde. */
  read(): Promise<ScoutHole[] | null> {
    if (this.now() < this.until) return Promise.resolve(this.cached);
    this.pending ??= this.load().finally(() => (this.pending = null));
    return this.pending;
  }

  private async load(): Promise<ScoutHole[] | null> {
    try {
      const response = await request(this.fetch, SIGNATURES);
      if (!response.ok) throw new Error(String(response.status));
      const rows = (await readJson(response, 8 * 1024 * 1024)) as Row[];
      this.cached = rows
        .filter((row) => row.signature_type === "wormhole" && row.out_system_name && row.in_system_name)
        .map((row) => ({
          id: row.id,
          hub: row.out_system_name!,
          hubSignature: row.out_signature ?? "",
          type: row.wh_type ?? "",
          system: row.in_system_name!,
          signature: row.in_signature ?? "",
          class: row.in_system_class ?? "",
          region: row.in_region_name ?? "",
          maxShip: row.max_ship_size ?? "",
          expiresAt: row.expires_at,
        }))
        .sort((a, b) => a.system.localeCompare(b.system));
      this.until = this.now() + FRESH_MS;
    } catch (error) {
      this.log(`Falha ao ler os wormholes do EVE-Scout: ${String(error)}`);
      this.cached = null;
      this.until = this.now() + RETRY_MS;
    }
    return this.cached;
  }
}
