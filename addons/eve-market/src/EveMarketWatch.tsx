import { desktopEveMarket } from "@shared/host/desktop";
import { toElectron, useOverlayShortcuts } from "@shared/host/hotkeys";
import { useMessages, usePublish } from "@shared/lib/page-messages";
import { useEffect, useState } from "react";

/** Aberto ou fechado, para o painel. */
export const MARKET_OPEN = "market.open";
/** Do painel: a pessoa fechou ou voltou ao jogo. */
export const MARKET_CLOSE = "market.close";

/** A página de fundo do mercado: o atalho abre e fecha o mercado sobre o jogo (ADR 0080). Não desenha nada. */
export function EveMarketWatch() {
  const key = useOverlayShortcuts((state) => state.market);
  const [open, setOpen] = useState(false);
  useEffect(() => desktopEveMarket()?.listen([toElectron(key)], () => setOpen((current) => !current)), [key]);
  useMessages((message) => {
    if (message.type === MARKET_CLOSE) setOpen(false);
  });
  usePublish(MARKET_OPEN, open, ["panels"]);
  return null;
}
