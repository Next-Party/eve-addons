"use client";

import type { CSSProperties, PointerEvent } from "react";
import { create } from "zustand";
import { getDesktopBridge } from "./desktop-bridge";
import { compareVersions } from "./wow";

const KEY = "nextparty.eve-overlay.v3";

/** O que o EVE mostra sobre o jogo, cada um no seu lugar (ADR 0080). `button` abre o editor. */
export const EVE_HUDS = ["route", "intel", "voice", "local", "button"] as const;
export type EveHud = (typeof EVE_HUDS)[number];

/** Largura em px no tamanho normal; a do `local` é a de cada coluna. */
export const EVE_HUD_WIDTH: Record<EveHud, number> = { route: 300, intel: 300, voice: 220, local: 220, button: 44 };

export interface EveHudLayout {
  /** Fração do espaço livre (0 = encostado à esquerda/em cima, 1 = à direita/embaixo): vale em qualquer monitor. */
  x: number;
  y: number;
  /** Porcentagens. */
  scale: number;
  opacity: number;
  visible: boolean;
  /** Travado: não arrasta nem muda de tamanho. */
  locked: boolean;
}

const LIMITS = { x: [0, 1], y: [0, 1], scale: [60, 200], opacity: [10, 100] } as const;
const START: Record<EveHud, Pick<EveHudLayout, "x" | "y">> = {
  route: { x: 0.5, y: 0.02 },
  intel: { x: 0.5, y: 0.2 },
  voice: { x: 0.02, y: 0.4 },
  local: { x: 0.02, y: 0.08 },
  button: { x: 0.8, y: 0.02 },
};

/** Cada valor dentro do limite; o que vier estragado volta ao padrão. */
export function readLayout(raw: string | null): Record<EveHud, EveHudLayout> {
  let saved: Partial<Record<string, Record<string, unknown> | null>> = {};
  try {
    saved = (JSON.parse(raw ?? "{}") as typeof saved | null) ?? {};
  } catch {
    // Estragado: vale o padrão.
  }
  return Object.fromEntries(
    EVE_HUDS.map((hud) => {
      const layout: EveHudLayout = { ...START[hud], scale: 100, opacity: 80, visible: true, locked: false };
      const from = saved[hud] ?? {};
      for (const key of ["x", "y", "scale", "opacity"] as const) {
        const value = from[key];
        if (typeof value === "number" && Number.isFinite(value)) layout[key] = Math.min(LIMITS[key][1], Math.max(LIMITS[key][0], value));
      }
      for (const key of ["visible", "locked"] as const) if (typeof from[key] === "boolean") layout[key] = from[key];
      return [hud, layout];
    }),
  ) as Record<EveHud, EveHudLayout>;
}

function stored(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

interface LayoutStore {
  huds: Record<EveHud, EveHudLayout>;
  change: (hud: EveHud, change: Partial<EveHudLayout>) => void;
}

/** Vale neste PC, para o site e para a janela sobre o jogo: mexer numa muda a outra na hora. */
export const useEveOverlayLayout = create<LayoutStore>((set, get) => ({
  huds: readLayout(typeof window === "undefined" ? null : stored()),
  change: (hud, change) => {
    const { huds } = get();
    const raw = JSON.stringify({ ...huds, [hud]: { ...huds[hud], ...change } });
    set({ huds: readLayout(raw) });
    try {
      window.localStorage.setItem(KEY, raw);
    } catch {
      // Sem storage: vale só agora.
    }
  },
}));

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === KEY) useEveOverlayLayout.setState({ huds: readLayout(event.newValue) });
  });
}

/** O lugar do HUD dentro do elemento que o contém. */
export function placeHud({ x, y }: EveHudLayout, scale = 1): CSSProperties {
  return {
    left: `${x * 100}%`,
    top: `${y * 100}%`,
    transform: `translate(${-x * 100}%, ${-y * 100}%) scale(${scale})`,
    transformOrigin: `${x * 100}% ${y * 100}%`,
  };
}

/** Arrasta o HUD dentro do elemento que o contém; pela alça (`data-resize`), muda o tamanho. */
export function dragHud(event: PointerEvent<HTMLElement>, hud: EveHud): void {
  const { huds, change } = useEveOverlayLayout.getState();
  const start = huds[hud];
  if (start.locked) return;
  const panel = event.currentTarget;
  const area = panel.parentElement!.getBoundingClientRect();
  const size = panel.getBoundingClientRect();
  const from = { x: event.clientX, y: event.clientY };
  const resizing = (event.target as HTMLElement).dataset.resize;
  panel.setPointerCapture(event.pointerId);
  panel.onpointermove = (move) => {
    const dx = move.clientX - from.x;
    if (resizing) {
      // Cresce a partir do ponto em que está preso: só a parte do lado da alça anda com o mouse.
      const grown = resizing === "right" ? dx / (1 - start.x) : -dx / start.x;
      change(hud, { scale: Math.round((start.scale * (size.width + grown)) / size.width) });
      return;
    }
    change(hud, {
      x: start.x + dx / Math.max(1, area.width - size.width),
      y: start.y + (move.clientY - from.y) / Math.max(1, area.height - size.height),
    });
  };
  panel.onlostpointercapture = () => {
    panel.onpointermove = null;
  };
}

/** O app 1.0.11 tem o botão sobre o jogo, o "Concluir" e o atalho de esconder. A janela do jogo não tem a ponte: diz a versão no user agent. */
export function hasOverlayButton(): boolean {
  const version = getDesktopBridge()?.appVersion ?? /NextParty\/([\d.]+)/i.exec(window.navigator.userAgent)?.[1] ?? "";
  return compareVersions(version, "1.0.11") >= 0;
}

/** Da janela do jogo para o app, que lê o `#` (ver `addon-overlay.ts` no app): ela não tem ponte. */
export function tellOverlayApp(message: { done: true } | { button: [number, number, number, number] | null }): void {
  window.location.hash = encodeURIComponent(JSON.stringify(message));
}
