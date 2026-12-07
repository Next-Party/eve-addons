import { create } from "zustand";
import type { EveRouteInput } from "./queries-eve";
import { onStorageChange } from "./storage-sync";

const KEY = "nextparty.eve-route.v1";

/** A rota guardada; o que vier estragado vale como nenhuma. */
export function readWatchedRoute(raw: string | null): EveRouteInput | null {
  try {
    const saved = JSON.parse(raw ?? "null") as Partial<EveRouteInput> | null;
    if (!saved || !Array.isArray(saved.stops) || saved.stops.length < 2 || !saved.stops.every((stop) => typeof stop === "string" && stop.length > 0)) return null;
    return { stops: saved.stops, highSec: saved.highSec !== false };
  } catch {
    return null;
  }
}

function stored(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/**
 * A rota vigiada neste PC (ADR 0080). A interface do eve-gates escolhe; a página de fundo dele avisa dos incidentes, e
 * a do eve-intel, se instalado, conta os sistemas da rota como perto.
 */
export const useWatchedRoute = create<{ route: EveRouteInput | null; setRoute: (route: EveRouteInput | null) => void }>((set) => ({
  route: typeof window === "undefined" ? null : readWatchedRoute(stored()),
  setRoute: (route) => {
    set({ route });
    try {
      if (route) window.localStorage.setItem(KEY, JSON.stringify(route));
      else window.localStorage.removeItem(KEY);
    } catch {
      // Sem storage: vale só nesta página.
    }
  },
}));

onStorageChange(KEY, (raw) => useWatchedRoute.setState({ route: readWatchedRoute(raw) }));

/** Com origem e destino (o `MaxStops` da API). */
export const MAX_ROUTE_STOPS = 10;

/** A parada nova entra antes do destino: o destino continua sendo o fim da viagem. Cheia, nada muda. */
export function addRouteStop(stops: readonly string[]): string[] {
  if (stops.length >= MAX_ROUTE_STOPS) return [...stops];
  return [...stops.slice(0, -1), "", ...stops.slice(-1)];
}

/** A origem fica (é onde a pessoa está) e a rota nunca tem menos de dois sistemas. */
export function canRemoveRouteStop(stops: readonly string[], index: number): boolean {
  return stops.length > 2 && index > 0 && index < stops.length;
}

export function removeRouteStop(stops: readonly string[], index: number): string[] {
  return canRemoveRouteStop(stops, index) ? stops.filter((_, at) => at !== index) : [...stops];
}

export function setRouteStop(stops: readonly string[], index: number, value: string): string[] {
  return stops.map((stop, at) => (at === index ? value : stop));
}

/** A rota pronta para vigiar, ou nula enquanto falta um sistema. */
export function routeFromStops(stops: readonly string[], highSec: boolean): EveRouteInput | null {
  const trimmed = stops.map((stop) => stop.trim());
  if (trimmed.length < 2 || trimmed.some((stop) => stop.length === 0)) return null;
  return { stops: trimmed, highSec };
}

/** O nome do campo pela posição: o primeiro é a origem, o último o destino, o resto as paradas. */
export function routeStopLabel(index: number, count: number): "eve.routeFrom" | "eve.routeVia" | "eve.routeTo" {
  return index === 0 ? "eve.routeFrom" : index < count - 1 ? "eve.routeVia" : "eve.routeTo";
}
