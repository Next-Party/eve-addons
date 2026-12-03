"use client";

import { create } from "zustand";
import type { EveNearbySystem } from "./eve-intel";
import type { EveScanned } from "./eve-threat";
import type { EveGateActivity, EveRouteHop, EveRouteInput } from "./queries-eve";

/** A última análise do Local pelo atalho. `idle`: o que estava copiado não era uma lista de pilotos. */
export interface EveLocalResult {
  status: "idle" | "pending" | "success" | "error";
  detailed: boolean;
  pilots: EveScanned[];
  /** Sumindo da tela. */
  leaving: boolean;
}

/** O que o painel do EVE mostra sobre o jogo (ADR 0080). Vem da janela do site, pronto. */
export interface EveOverlayState {
  route: { stops: string[]; jumps: number; live: boolean; gates: EveGateActivity[] } | null;
  /** Avisos de intel perto, os novos primeiro. */
  intel: (EveNearbySystem & { id: string; text: string })[];
  /** Quem está falando na sala de voz em que a pessoa está. */
  speakers: string[];
  /** Aparece mesmo com o resto desligado, e some sozinha. */
  local: EveLocalResult | null;
  /** O mercado aberto sobre o jogo. */
  market: boolean;
}

interface EveWatch {
  local: EveLocalResult | null;
  setLocal: (local: EveLocalResult | null) => void;
  market: boolean;
  setMarket: (market: boolean) => void;
  /** A rota vigiada, em qualquer tela do app. */
  route: EveRouteInput | null;
  /** A pessoa quer o painel sobre o jogo. */
  overlay: boolean;
  panel: EveOverlayState | null;
  setRoute: (route: EveRouteInput | null) => void;
  setOverlay: (overlay: boolean) => void;
  setPanel: (panel: EveOverlayState | null) => void;
  reset: () => void;
}

const IDLE = { route: null, overlay: false, panel: null, local: null, market: false };

/** Só a tela do addon liga isto: sem rota nem painel, o resto do EVE nem baixa. */
export const useEveWatch = create<EveWatch>((set) => ({
  ...IDLE,
  setRoute: (route) => set({ route }),
  setOverlay: (overlay) => set(overlay ? { overlay } : { overlay, panel: null, local: null, market: false }),
  // Sem mais nada para mostrar, a janela do jogo fecha.
  setLocal: (local) => set((state) => (local || state.overlay || state.market ? { local } : { local, panel: null })),
  setMarket: (market) => set((state) => (market || state.overlay || state.local ? { market } : { market, panel: null })),
  setPanel: (panel) => set({ panel }),
  reset: () => set(IDLE),
}));

/** A segurança como o jogo mostra: uma casa, e 0,01 já vira 0,1. */
export function eveSecurity(value: number): string {
  return (value > 0 && value < 0.05 ? 0.1 : Math.round(value * 10) / 10).toFixed(1);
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
