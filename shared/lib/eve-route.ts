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
