"use client";

import { create } from "zustand";
import type { EveNearbySystem } from "./eve-intel";
import type { EveGateActivity, EveRouteInput } from "./queries-eve";

/** O que o painel do EVE mostra sobre o jogo (ADR 0080). Vem da janela do site, pronto. */
export interface EveOverlayState {
  route: { from: string; to: string; jumps: number; live: boolean; gates: EveGateActivity[] } | null;
  /** Avisos de intel perto, os novos primeiro. */
  intel: (EveNearbySystem & { id: string; text: string })[];
  /** Quem está falando na sala de voz em que a pessoa está. */
  speakers: string[];
}

interface EveWatch {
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

const IDLE = { route: null, overlay: false, panel: null };

/** Só a tela do addon liga isto: sem rota nem painel, o resto do EVE nem baixa. */
export const useEveWatch = create<EveWatch>((set) => ({
  ...IDLE,
  setRoute: (route) => set({ route }),
  setOverlay: (overlay) => set(overlay ? { overlay } : { overlay, panel: null }),
  setPanel: (panel) => set({ panel }),
  reset: () => set(IDLE),
}));

/** A segurança como o jogo mostra: uma casa, e 0,01 já vira 0,1. */
export function eveSecurity(value: number): string {
  return (value > 0 && value < 0.05 ? 0.1 : Math.round(value * 10) / 10).toFixed(1);
}

/** Os sistemas com camp que não estavam na lista anterior; na primeira resposta da rota, nenhum: a pessoa está vendo. */
export function newCamps(before: ReadonlySet<string> | null, now: string[]): string[] {
  return before ? now.filter((system) => !before.has(system)) : [];
}
