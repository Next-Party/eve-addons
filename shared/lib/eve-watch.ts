import type { EveDscanClass } from "./eve-dscan";
import type { EveIntelReport } from "./eve-intel";
import type { EveScanned } from "./eve-threat";
import type { EveGateActivity, EveRouteHop } from "./queries-eve";

/** A última análise do Local pelo atalho. `idle`: o que estava copiado não era uma lista de pilotos. */
export interface EveLocalResult {
  status: "idle" | "pending" | "success" | "error";
  detailed: boolean;
  pilots: EveScanned[];
  /** Sumindo da tela. */
  leaving: boolean;
  /** O que deu o aviso à sala. */
  notice?: "reportSent" | "reportFailed" | "reportNoRoom" | "reportEmpty" | null;
  /** As naves do D-scan copiado, no lugar dos pilotos. */
  dscan?: EveDscanClass[];
  /** Veio de outra pessoa da sala de voz. */
  alert?: { from: string; system: string | null; count: number; total: number };
  /** A pessoa travou o resultado na tela pelo painel: não some sozinho. */
  pinned?: boolean;
}

/** Um sistema da rota: `camped` e `kills` vêm dos portões dele, `intel` do canal de intel. */
export interface EveRouteSystem {
  name: string;
  security: number;
  alert: "camped" | "intel" | "kills" | null;
}

/** A rota vigiada como o painel dela mostra sobre o jogo; a página de fundo do eve-gates monta e manda pronta. */
export interface EveRoutePanel {
  stops: string[];
  jumps: number;
  live: boolean;
  gates: EveGateActivity[];
  /** Cada sistema da rota, na ordem, para a barra de quadrados (a do jogo, pintada pelos alertas). */
  systems: EveRouteSystem[];
  /** Os sistemas da rota que os canais de intel citaram há pouco (do addon de intel, pelo host). */
  intel: string[];
}

/** Um aviso de intel como o painel dele mostra. */
export type EveIntelPanelReport = Pick<EveIntelReport, "id" | "system" | "jumps" | "text" | "at" | "clear">;

/** O exemplo dos painéis (a prévia do editor do overlay e o modo de desenvolvimento). */
export interface EvePanelSample {
  route: EveRoutePanel;
  intel: EveIntelPanelReport[];
  local: EveLocalResult;
}

/** A segurança como o jogo mostra: uma casa, e 0,01 já vira 0,1. */
export function eveSecurity(value: number): string {
  return (value > 0 && value < 0.05 ? 0.1 : Math.round(value * 10) / 10).toFixed(1);
}

/** De 0 (NullSec) a 10: a cor do sistema, como no mapa do jogo (`--eve-security-*`). */
export function eveSecurityStep(value: number): number {
  return Math.max(0, Math.round(Number(eveSecurity(value)) * 10));
}

/** Minutos inteiros desde a hora; em HighSec, dizem se a polícia do jogo ainda está lá. */
export function minutesSince(iso: string, now: number): number {
  return Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));
}

/** O que avisar sobre a rota: um item por sistema com nave destruída nos portões dela, e mais um se virou camp. */
export function routeIncidents(hops: readonly EveRouteHop[]): string[] {
  return hops.flatMap(({ system, gates }) => (gates.length === 0 ? [] : gates.some((gate) => gate.camped) ? [system, `${system}!`] : [system]));
}

/** Os sistemas com incidente novo desde a lista anterior; na primeira resposta da rota, nenhum: a pessoa está vendo. */
export function newIncidents(before: ReadonlySet<string> | null, now: string[]): string[] {
  return before ? [...new Set(now.filter((incident) => !before.has(incident)).map((incident) => incident.replace("!", "")))] : [];
}

/** Os nomes que contêm o texto (em minúsculas): antes quem começa com ele e, no empate, o mais curto. */
export function searchNames<T>(names: Record<string, T>, term: string, max: number): [string, T][] {
  return Object.entries(names)
    .filter(([name]) => name.toLowerCase().includes(term))
    .sort(([a], [b]) => Number(b.toLowerCase().startsWith(term)) - Number(a.toLowerCase().startsWith(term)) || a.length - b.length)
    .slice(0, max);
}
