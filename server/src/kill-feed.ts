import { readFile, writeFile } from "node:fs/promises";
import { type GateKill, type GateWatch, WINDOW_MS } from "./gate-watch.ts";
import { type Fetch, readJson, request } from "./http-client.ts";

const FEED = "https://r2z2.zkillboard.com/ephemeral/";
/** Quanto voltar ao ligar: cobre cerca de uma hora de mortes. */
const BACKFILL = 1000;
/** O limite é 15 pedidos por segundo por IP, com bloqueio de 1 hora para quem passa. */
const PACE_MS = 125;
/** A pausa quando a recusa não diz quanto esperar. */
const PAUSE_MS = 60 * 60_000;
/** Passadas seguidas sem morte nova até ler o ponto de partida de novo (uma passada a cada 10 s). */
const STALLED_RUNS = 6;
const LIVE_MS = 2 * 60_000;
const MAX_BYTES = 8 * 1024 * 1024;
const MAX_KILLS = 5_000;

/** O killmail como o zKillboard entrega, só com o que os portões e o killfeed do NextParty usam. */
export interface Killmail extends GateKill {
  esi: GateKill["esi"] & {
    victim: GateKill["esi"]["victim"] & { character_id?: number; corporation_id?: number; alliance_id?: number };
    attackers: { corporation_id?: number; alliance_id?: number }[];
  };
  zkb: { npc: boolean; totalValue: number };
}

export interface KillPage {
  /** O fluxo está em dia. */
  live: boolean;
  /** A última sequência já lida: de onde continuar. */
  next: number;
  /** Há mais depois destas. */
  more: boolean;
  kills: { sequence: number; killmail: Killmail }[];
}

/** Só os campos usados, conferidos; nulo se faltar algum. Uma morte grande traz centenas de atacantes: aqui, cada corporação uma vez. */
export function trimKillmail(raw: unknown): Killmail | null {
  const { killmail_id, esi, zkb } = (raw ?? {}) as Partial<Killmail>;
  const victim = esi?.victim;
  if (typeof killmail_id !== "number" || !victim || typeof victim.ship_type_id !== "number" || typeof esi?.solar_system_id !== "number" || !Number.isFinite(Date.parse(esi.killmail_time))) return null;
  const at = victim.position;
  const attackers = new Map((Array.isArray(esi.attackers) ? esi.attackers : []).map(({ corporation_id, alliance_id }) => [`${corporation_id}/${alliance_id}`, { corporation_id, alliance_id }]));
  return {
    killmail_id,
    esi: {
      killmail_time: esi.killmail_time,
      solar_system_id: esi.solar_system_id,
      victim: {
        ship_type_id: victim.ship_type_id,
        character_id: victim.character_id,
        corporation_id: victim.corporation_id,
        alliance_id: victim.alliance_id,
        ...(at ? { position: { x: at.x, y: at.y, z: at.z } } : {}),
      },
      attackers: [...attackers.values()],
    },
    zkb: { npc: zkb?.npc === true, totalValue: typeof zkb?.totalValue === "number" ? zkb.totalValue : 0 },
  };
}

export interface KillFeedOptions {
  fetch: Fetch;
  /** Onde a última recusa fica guardada: pedir de novo antes da hora renova o bloqueio, também depois de reiniciar. */
  pauseFile: string;
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
  log?: (message: string) => void;
}

/**
 * O único leitor do fluxo público de mortes do zKillboard (R2Z2): o limite é por IP, e quem mais precisa das mortes (o
 * killfeed do NextParty) lê daqui, por `page`. Guarda a última hora na memória.
 */
export class KillFeed {
  private readonly fetch: Fetch;
  private readonly pauseFile: string;
  private readonly now: () => number;
  private readonly wait: (ms: number) => Promise<void>;
  private readonly log: (message: string) => void;
  private readonly kills = new Map<number, Killmail>();
  private nextSequence = 0;
  private stalled = 0;
  private caughtUpAt = -Infinity;
  private pausedUntil: number | null = null;

  constructor(options: KillFeedOptions) {
    this.fetch = options.fetch;
    this.pauseFile = options.pauseFile;
    this.now = options.now ?? Date.now;
    this.wait = options.wait ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.log = options.log ?? console.log;
  }

  /** Fora disso, "nenhuma morte" não quer dizer que o caminho está livre. */
  get live(): boolean {
    return this.now() - this.caughtUpAt < LIVE_MS;
  }

  /** Uma passada: do ponto em que parou até a última morte. */
  async runOnce(watch: GateWatch): Promise<void> {
    this.pausedUntil ??= await this.readPause();
    if (this.now() < this.pausedUntil) return;

    // O sequence.json é só o ponto de partida (o zKillboard o guarda em cache por um dia): daí em diante, de um em um
    // até o 404.
    let latest = 0;
    if (this.nextSequence === 0 || this.stalled >= STALLED_RUNS) {
      const response = await this.read("sequence");
      if (!response) return;
      if (!response.ok) throw new Error(`zKillboard, sequence: ${response.status}`);
      const { sequence } = (await readJson(response, MAX_BYTES)) as { sequence?: unknown };
      if (typeof sequence !== "number") throw new Error("zKillboard, sequence: resposta estranha");
      latest = sequence;
      this.nextSequence = Math.max(this.nextSequence, latest - BACKFILL);
      this.stalled = 0;
    }

    const start = this.nextSequence;
    for (;;) {
      const sequence = this.nextSequence;
      const response = await this.read(String(sequence));
      if (!response) return;
      if (response.status === 404) {
        await response.body?.cancel();
        if (sequence > latest) break;
      } else {
        if (!response.ok) throw new Error(`zKillboard, ${sequence}: ${response.status}`);
        this.add(sequence, await this.parse(response, sequence), watch);
      }
      this.nextSequence += 1;
    }

    // Morte nova a cada poucos segundos é o normal: um minuto inteiro no 404 é um buraco no fluxo, e o ponto de partida
    // é lido de novo.
    this.stalled = this.nextSequence === start ? this.stalled + 1 : 0;
    this.caughtUpAt = this.now();
    watch.prune(this.caughtUpAt);
    for (const [sequence, kill] of this.kills) if (Date.parse(kill.esi.killmail_time) < this.caughtUpAt - WINDOW_MS) this.kills.delete(sequence);
  }

  /** As mortes depois de `after`, em ordem. */
  page(after: number, limit: number): KillPage {
    const newer = [...this.kills].filter(([sequence]) => sequence > after);
    const kills = newer.slice(0, limit).map(([sequence, killmail]) => ({ sequence, killmail }));
    const more = newer.length > kills.length;
    return { live: this.live, next: more ? kills.at(-1)!.sequence : Math.max(after, this.nextSequence - 1), more, kills };
  }

  private add(sequence: number, kill: Killmail | null, watch: GateWatch): void {
    if (!kill) return;
    watch.add(kill);
    this.kills.set(sequence, kill);
    if (this.kills.size > MAX_KILLS) this.kills.delete(this.kills.keys().next().value!);
  }

  private async parse(response: Response, sequence: number): Promise<Killmail | null> {
    try {
      const kill = trimKillmail(await readJson(response, MAX_BYTES));
      if (kill) return kill;
    } catch (error) {
      // Prazo ou conexão: a próxima passada tenta a mesma morte. Só o JSON estragado é pulado.
      if (!(error instanceof SyntaxError)) throw error;
    }
    this.log(`Killmail ${sequence} ilegível; pulado.`);
    return null;
  }

  /** Um arquivo do fluxo, no ritmo dele. Nulo se o zKillboard recusou: a pausa já está gravada. */
  private async read(file: string): Promise<Response | null> {
    await this.wait(PACE_MS);
    const response = await request(this.fetch, `${FEED}${file}.json`);
    if (response.status !== 403 && response.status !== 429) return response;
    await response.body?.cancel();
    const asked = Number(response.headers.get("Retry-After"));
    // A folga evita voltar em cima do prazo.
    const pause = asked > 0 ? asked * 1000 + 30_000 : PAUSE_MS;
    this.pausedUntil = this.now() + pause;
    this.log(`O zKillboard recusou ${file} com ${response.status}; pausa de ${Math.round(pause / 1000)} s.`);
    await writeFile(this.pauseFile, JSON.stringify({ until: this.pausedUntil })).catch((error: unknown) => this.log(`A pausa não foi gravada: ${String(error)}`));
    return null;
  }

  private async readPause(): Promise<number> {
    try {
      const { until } = JSON.parse(await readFile(this.pauseFile, "utf8")) as { until?: unknown };
      return typeof until === "number" ? until : 0;
    } catch {
      return 0;
    }
  }
}
