/** Um sistema solar do EVE. */
export interface EveSystem {
  id: number;
  name: string;
  security: number;
}

/** Um stargate: está em `systemId`, nesta posição, e leva a `toSystemId`. */
export interface EveGate {
  systemId: number;
  toSystemId: number;
  x: number;
  y: number;
  z: number;
}

/** Movimento num stargate na última hora. `camped`: alguém parece estar esperando nele agora. */
export interface GateActivity {
  system: EveSystem;
  to: EveSystem;
  kills: number;
  lastKillAt: number;
  camped: boolean;
}

/** Um wormhole que a rota pode usar, visto de quem entra: `signature` é a deste lado. */
export interface RouteHole {
  signature: string;
  type: string;
  maxShip: string;
  expiresAt: string;
}

/**
 * O que a rota evita e usa, com as ligações pela chave `de>para`. `camped`: só passadas sem outro caminho. `avoid`:
 * sistemas em que ela nunca entra.
 */
export interface RouteRules {
  camped: ReadonlySet<string>;
  avoid: ReadonlySet<number>;
  holes: ReadonlyMap<string, RouteHole>;
}

/** Um wormhole do EVE-Scout, o bastante para a rota. */
export interface ScoutedHole {
  hub: string;
  hubSignature: string;
  type: string;
  system: string;
  signature: string;
  maxShip: string;
  expiresAt: string;
}

/** O pedaço do killmail que interessa aos portões. */
export interface GateKill {
  killmail_id: number;
  esi: {
    killmail_time: string;
    solar_system_id: number;
    victim: { ship_type_id: number; position?: { x: number; y: number; z: number } };
  };
  zkb: { npc: boolean };
}

export const NO_RULES: RouteRules = { camped: new Set(), avoid: new Set(), holes: new Map() };

export const WINDOW_MS = 60 * 60_000;
/** Duas naves no mesmo portão dentro deste tempo: é camp, não briga de passagem. */
const CAMP_WINDOW_MS = 30 * 60_000;
const CAMP_KILLS = 2;
/** 100 km, em metros. */
const GATE_RANGE = 100_000;
/** Cápsula e cápsula genolution: a mesma morte da nave, contada de novo. */
const PODS = [670, 33328];
/** Uma hora normal tem perto de mil mortes: o teto só segura um fluxo estragado. */
const MAX_KILLS = 20_000;

export const link = (from: number, to: number): string => `${from}>${to}`;
const nameKey = (name: string): string => name.trim().toLowerCase();
/** O jogo arredonda: 0,45 já aparece como 0,5, alta segurança. */
const isHighSec = (system: EveSystem): boolean => system.security >= 0.45;

/**
 * O mapa de stargates e as naves destruídas na última hora: diz quais portões estão sendo vigiados (gate camp) e traça
 * rotas. Só memória, sem rede: quem alimenta é o `KillFeed`.
 */
export class GateWatch {
  private readonly systems = new Map<number, EveSystem>();
  private readonly byName = new Map<string, EveSystem>();
  private readonly gates = new Map<number, EveGate[]>();
  private readonly kills = new Map<number, { time: number; systemId: number; gateTo: number | null }>();

  constructor(systems: Iterable<EveSystem>, gates: Iterable<EveGate>) {
    for (const system of systems) {
      this.systems.set(system.id, system);
      if (!this.byName.has(nameKey(system.name))) this.byName.set(nameKey(system.name), system);
    }
    for (const gate of gates) {
      if (!this.systems.has(gate.systemId) || !this.systems.has(gate.toSystemId)) continue;
      const list = this.gates.get(gate.systemId);
      if (list) list.push(gate);
      else this.gates.set(gate.systemId, [gate]);
    }
  }

  find(name: string | null): EveSystem | null {
    return this.byName.get(nameKey(name ?? "")) ?? null;
  }

  private gatesOf(systemId: number): readonly EveGate[] {
    return this.gates.get(systemId) ?? [];
  }

  /** Morte para NPC, cápsula e posição fora do mapa não contam. */
  add(kill: GateKill): void {
    const { victim, solar_system_id: systemId, killmail_time: time } = kill.esi;
    if (kill.zkb.npc || PODS.includes(victim.ship_type_id) || !this.systems.has(systemId) || this.kills.size >= MAX_KILLS) return;
    const at = victim.position;
    const gate = at ? this.gatesOf(systemId).find((g) => (g.x - at.x) ** 2 + (g.y - at.y) ** 2 + (g.z - at.z) ** 2 <= GATE_RANGE ** 2) : undefined;
    this.kills.set(kill.killmail_id, { time: Date.parse(time), systemId, gateTo: gate?.toSystemId ?? null });
  }

  prune(now: number): void {
    for (const [id, kill] of this.kills) if (!(kill.time >= now - WINDOW_MS)) this.kills.delete(id);
  }

  /** Os portões com mortes na última hora, os com camp primeiro. */
  activity(now: number): GateActivity[] {
    const groups = new Map<string, GateActivity & { recent: number }>();
    for (const { time, systemId, gateTo } of this.kills.values()) {
      if (gateTo === null || time < now - WINDOW_MS) continue;
      const key = link(systemId, gateTo);
      let group = groups.get(key);
      if (!group) {
        group = { system: this.systems.get(systemId)!, to: this.systems.get(gateTo)!, kills: 0, lastKillAt: 0, camped: false, recent: 0 };
        groups.set(key, group);
      }
      group.kills += 1;
      group.lastKillAt = Math.max(group.lastKillAt, time);
      if (time >= now - CAMP_WINDOW_MS) group.recent += 1;
      group.camped = group.recent >= CAMP_KILLS;
    }
    return [...groups.values()]
      .map(({ system, to, kills, lastKillAt, camped }) => ({ system, to, kills, lastKillAt, camped }))
      .sort((a, b) => Number(b.camped) - Number(a.camped) || b.kills - a.kills || b.lastKillAt - a.lastKillAt);
  }

  /** Mortes na última hora por sistema. */
  killsBySystem(now: number): Map<number, number> {
    const counts = new Map<number, number>();
    for (const { time, systemId } of this.kills.values()) if (time >= now - WINDOW_MS) counts.set(systemId, (counts.get(systemId) ?? 0) + 1);
    return counts;
  }

  /** Os sistemas a até `jumps` saltos, com a distância; o próprio é 0. */
  nearby(from: EveSystem, jumps: number): Map<EveSystem, number> {
    const distances = new Map([[from, 0]]);
    // O Map é percorrido na ordem de entrada e enxerga o que entra no meio: já é a fila da busca em largura.
    for (const [current, distance] of distances) {
      if (distance >= jumps) break;
      for (const gate of this.gatesOf(current.id)) {
        const next = this.systems.get(gate.toSystemId)!;
        if (!distances.has(next)) distances.set(next, distance + 1);
      }
    }
    return distances;
  }

  /**
   * Os wormholes abertos entre sistemas do mapa, nos dois sentidos. Onde já há stargate, vale o stargate; com dois
   * buracos iguais, o que fecha por último.
   */
  holes(scouted: readonly ScoutedHole[], now: number): Map<string, RouteHole> {
    const holes = new Map<string, RouteHole>();
    const open = scouted.filter((hole) => Date.parse(hole.expiresAt) > now).sort((a, b) => Date.parse(b.expiresAt) - Date.parse(a.expiresAt));
    for (const { hub, system, hubSignature, signature, type, maxShip, expiresAt } of open) {
      const a = this.find(hub);
      const b = this.find(system);
      if (!a || !b || holes.has(link(a.id, b.id)) || this.gatesOf(a.id).some((gate) => gate.toSystemId === b.id)) continue;
      holes.set(link(a.id, b.id), { signature: hubSignature, type, maxShip, expiresAt });
      holes.set(link(b.id, a.id), { signature, type, maxShip, expiresAt });
    }
    return holes;
  }

  /**
   * O caminho com menos saltos, com origem e destino; nulo sem caminho. A mais segura desvia do LowSec e do NullSec
   * enquanto houver volta, por mais longa que seja, e não troca um camp em HighSec por um atalho fora dele.
   */
  route(from: EveSystem, to: EveSystem, safest: boolean, rules: RouteRules = NO_RULES): EveSystem[] | null {
    // Mais que qualquer volta só por HighSec.
    const dangerCost = 10_000;
    const campCost = 100_000;
    const highSecCampCost = dangerCost / 2;
    const holes = new Map<number, number[]>();
    for (const key of rules.holes.keys()) {
      const [a, b] = key.split(">").map(Number) as [number, number];
      holes.set(a, [...(holes.get(a) ?? []), b]);
    }
    const cameFrom = new Map([[from.id, from.id]]);
    const costs = new Map([[from.id, 0]]);
    const queue = new MinHeap();
    queue.push(from.id, 0);
    for (let item = queue.pop(); item && item.id !== to.id; item = queue.pop()) {
      const current = this.systems.get(item.id)!;
      if (item.cost > costs.get(current.id)!) continue;
      for (const id of [...this.gatesOf(current.id).map((gate) => gate.toSystemId), ...(holes.get(current.id) ?? [])]) {
        if (rules.avoid.has(id)) continue;
        const neighbor = this.systems.get(id)!;
        let next = item.cost + (safest && !isHighSec(neighbor) ? dangerCost : 1);
        if (rules.camped.has(link(current.id, id))) next += safest && isHighSec(current) && isHighSec(neighbor) ? highSecCampCost : campCost;
        if (next < (costs.get(id) ?? Infinity)) {
          costs.set(id, next);
          cameFrom.set(id, current.id);
          queue.push(id, next);
        }
      }
    }
    if (!cameFrom.has(to.id)) return null;
    const route = [to];
    while (route.at(-1)!.id !== from.id) route.push(this.systems.get(cameFrom.get(route.at(-1)!.id)!)!);
    return route.reverse();
  }

  /**
   * A rota por todas as paradas, na ordem; nula se algum trecho não tem caminho. `avoidCamps`: desvia dos camps de agora
   * e diz de quais (`avoided`), porque quem já viaja pelo caminho direto precisa saber.
   */
  plan(stops: readonly EveSystem[], safest: boolean, avoidCamps: boolean, rules: RouteRules, now: number): { route: EveSystem[]; avoided: GateActivity[] } | null {
    const direct = this.trace(stops, safest, rules);
    if (!direct) return null;
    const camps = avoidCamps ? this.activity(now).filter((gate) => gate.camped) : [];
    if (!camps.some((gate) => uses(direct, gate))) return { route: direct, avoided: [] };
    // O portão com camp é perigoso para quem sai por ele e para quem chega nele.
    const camped = new Set(camps.flatMap((gate) => [link(gate.system.id, gate.to.id), link(gate.to.id, gate.system.id)]));
    const route = this.trace(stops, safest, { ...rules, camped })!;
    return { route, avoided: camps.filter((gate) => uses(direct, gate) && !uses(route, gate)) };
  }

  private trace(stops: readonly EveSystem[], safest: boolean, rules: RouteRules): EveSystem[] | null {
    const route = [stops[0]!];
    for (const stop of stops.slice(1)) {
      const leg = this.route(route.at(-1)!, stop, safest, rules);
      if (!leg) return null;
      route.push(...leg.slice(1));
    }
    return route;
  }
}

function uses(route: readonly EveSystem[], { system, to }: GateActivity): boolean {
  return route.some((from, index) => {
    const next = route[index + 1];
    return (from === system && next === to) || (from === to && next === system);
  });
}

/** Fila de prioridade: sai primeiro o menor custo. */
class MinHeap {
  private readonly items: { id: number; cost: number }[] = [];

  push(id: number, cost: number): void {
    const items = this.items;
    let index = items.push({ id, cost }) - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (items[parent]!.cost <= items[index]!.cost) break;
      [items[parent], items[index]] = [items[index]!, items[parent]!];
      index = parent;
    }
  }

  pop(): { id: number; cost: number } | undefined {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (!last || items.length === 0) return top;
    items[0] = last;
    for (let index = 0; ; ) {
      const left = 2 * index + 1;
      const right = left + 1;
      let least = index;
      if (left < items.length && items[left]!.cost < items[least]!.cost) least = left;
      if (right < items.length && items[right]!.cost < items[least]!.cost) least = right;
      if (least === index) return top;
      [items[least], items[index]] = [items[index]!, items[least]!];
      index = least;
    }
  }
}
