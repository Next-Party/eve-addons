import { desktopAddonShortcut, desktopEveClients } from "@shared/host/desktop";
import { toElectron, useOverlayShortcuts } from "@shared/host/hotkeys";
import { useAddonShortcutKey } from "@shared/lib/addon-shortcuts";
import { useEffect, useMemo } from "react";
import { toggleEveClients, useEveClients } from "./eve-clients";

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

  // O atalho que liga e desliga as miniaturas sem sair do jogo. Fica ouvindo mesmo desligado (é ele que liga), e muda
  // o mesmo valor do "Mostrar as outras contas" da interface: ela relê do armazenamento na hora.
  const toggleKey = useAddonShortcutKey("thumbnails");
  useEffect(() => {
    const accelerator = toElectron(toggleKey);
    if (!clients || !accelerator) return;
    return desktopAddonShortcut("thumbnails")?.listen([accelerator], toggleEveClients);
  }, [clients, toggleKey]);
  return null;
}
