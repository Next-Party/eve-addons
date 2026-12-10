import { desktopAddonShortcut } from "@shared/host/desktop";
import { toElectron } from "@shared/host/hotkeys";
import { sendTo } from "@shared/lib/page-messages";
import { useEffect } from "react";

/** O atalho do mapa foi apertado: o painel abre a anotação, ou fecha se já estava aberta. */
export const MAP_EDIT = "map.edit";
/** A tecla padrão do atalho `open` do manifesto; quem hospeda troca pela que a pessoa escolheu. */
const OPEN_KEY = "Ctrl+Alt+KeyH";

/**
 * A página de fundo do mapa de wormholes: só ouve o atalho. Fica aqui, e não no painel, porque a página de fundo vive
 * enquanto o addon está ligado. Quem sabe se a anotação está aberta é o painel, por isso o aviso só diz "apertou".
 */
export function MapWatch() {
  useEffect(() => {
    const accelerator = toElectron(OPEN_KEY);
    if (!accelerator) return;
    return desktopAddonShortcut("open")?.listen([accelerator], () => sendTo("panels", { type: MAP_EDIT }));
  }, []);
  return null;
}
