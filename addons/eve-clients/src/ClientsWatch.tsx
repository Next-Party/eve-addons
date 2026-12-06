import { desktopEveClients } from "@shared/host/desktop";
import { toElectron, useOverlayShortcuts } from "@shared/host/hotkeys";
import { useEffect, useMemo } from "react";
import { useEveClients } from "./eve-clients";

/**
 * A página de fundo do eve-clients: com as miniaturas ligadas, pede ao app a janela das outras contas, com o atalho que
 * troca de cliente. Quem desenha as miniaturas e traz a janela para a frente é o app; daqui não sai tecla nem clique.
 */
export function ClientsWatch() {
  const clients = useMemo(() => desktopEveClients(), []);
  const on = useEveClients((state) => state.on);
  const nextKey = useOverlayShortcuts((state) => state.clients);
  useEffect(() => {
    if (clients && on) clients.open([toElectron(nextKey)]);
  }, [clients, on, nextKey]);
  useEffect(() => {
    if (clients && on) return () => clients.close();
  }, [clients, on]);
  return null;
}
