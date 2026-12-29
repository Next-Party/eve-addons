import { create } from "zustand";
import type { EveRouteInput, EveRouteOptions } from "./queries-eve";
import { onStorageChange } from "./storage-sync";

/** Sistemas na lista a evitar (o `MaxAvoided` da API). */
export const MAX_AVOIDED = 50;

const KEY = "nextparty.eve-route.v1";
/** As últimas escolhas: a lista a evitar continua valendo depois de parar de vigiar. */
const OPTIONS_KEY = "nextparty.eve-route-options.v1";

/** O que vier estragado ou de antes das opções vale como o padrão. */
function toOptions(saved: Partial<EveRouteOptions> | null): EveRouteOptions {
  return {
    avoidCamps: saved?.avoidCamps !== false,
    wormholes: saved?.wormholes === true,
    avoid: Array.isArray(saved?.avoid) ? saved.avoid.filter((system) => typeof system === "string" && system.length > 0).slice(0, MAX_AVOIDED) : [],
  };
}

export function readRouteOptions(raw: string | null): EveRouteOptions {
  try {
    return toOptions(JSON.parse(raw ?? "null") as Partial<EveRouteOptions> | null);
  } catch {
    return toOptions(null);
  }
}

/** A rota guardada; o que vier estragado vale como nenhuma. */
export function readWatchedRoute(raw: string | null): EveRouteInput | null {
  try {
    const saved = JSON.parse(raw ?? "null") as Partial<EveRouteInput> | null;
    if (!saved || !Array.isArray(saved.stops) || saved.stops.length < 2 || !saved.stops.every((stop) => typeof stop === "string" && stop.length > 0)) return null;
    return { stops: saved.stops, highSec: saved.highSec !== false, ...toOptions(saved) };
  } catch {
    return null;
  }
}

function stored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * A rota vigiada neste PC (ADR 0080). A interface do eve-gates escolhe; a página de fundo dele avisa dos incidentes, e
 * a do eve-intel, se instalado, conta os sistemas da rota como perto.
 */
export const useWatchedRoute = create<{ route: EveRouteInput | null; setRoute: (route: EveRouteInput | null) => void }>((set) => ({
  route: typeof window === "undefined" ? null : readWatchedRoute(stored(KEY)),
  setRoute: (route) => {
    set({ route });
    try {
      if (route) {
        window.localStorage.setItem(KEY, JSON.stringify(route));
        window.localStorage.setItem(OPTIONS_KEY, JSON.stringify(toOptions(route)));
      } else window.localStorage.removeItem(KEY);
    } catch {
      // Sem storage: vale só nesta página.
    }
  },
}));

onStorageChange(KEY, (raw) => useWatchedRoute.setState({ route: readWatchedRoute(raw) }));

/** As opções para começar um formulário: as da rota vigiada ou as últimas usadas neste PC. */
export function initialRouteOptions(route: EveRouteInput | null): EveRouteOptions {
  return route ? toOptions(route) : readRouteOptions(stored(OPTIONS_KEY));
}

/** O sistema novo entra no fim da lista a evitar; repetido, vazio ou com a lista cheia, nada muda. */
export function addAvoided(avoid: readonly string[], system: string): string[] {
  const name = system.trim();
  const there = avoid.some((item) => item.toLowerCase() === name.toLowerCase());
  return name.length === 0 || there || avoid.length >= MAX_AVOIDED ? [...avoid] : [...avoid, name];
}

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
export function routeFromStops(stops: readonly string[], highSec: boolean, options: EveRouteOptions): EveRouteInput | null {
  const trimmed = stops.map((stop) => stop.trim());
  if (trimmed.length < 2 || trimmed.some((stop) => stop.length === 0)) return null;
  return { stops: trimmed, highSec, ...options };
}

/** O nome do campo pela posição: o primeiro é a origem, o último o destino, o resto as paradas. */
export function routeStopLabel(index: number, count: number): "eve.routeFrom" | "eve.routeVia" | "eve.routeTo" {
  return index === 0 ? "eve.routeFrom" : index < count - 1 ? "eve.routeVia" : "eve.routeTo";
}
