"use client";

import { useEffect } from "react";
import { desktopEveMarket } from "@/lib/desktop-bridge";
import { useEveWatch } from "@/lib/eve-watch";
import { toElectron, useOverlayShortcuts } from "@/lib/overlay-shortcuts";

/** O atalho que abre e fecha o mercado sobre o jogo (ADR 0080). Não desenha nada. */
export function EveMarketWatch() {
  const key = useOverlayShortcuts((state) => state.market);
  const setMarket = useEveWatch((state) => state.setMarket);
  useEffect(() => desktopEveMarket()?.listen([toElectron(key)], () => setMarket(!useEveWatch.getState().market)), [key, setMarket]);
  useEffect(() => () => setMarket(false), [setMarket]);
  return null;
}
