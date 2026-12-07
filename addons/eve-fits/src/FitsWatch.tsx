import { desktopAddonShortcut } from "@shared/host/desktop";
import { toElectron } from "@shared/host/hotkeys";
import { useMessages, usePublish } from "@shared/lib/page-messages";
import { useEffect, useState } from "react";

/** Aberto ou fechado, para o painel. */
export const FITS_OPEN = "fits.open";
/** Fixo na tela: o app não tem o atalho (é antigo, ou é o site), então o painel não espera por ele. */
export const FITS_PINNED = "fits.pinned";
/** Do painel: a pessoa fechou, copiou (com a opção de fechar ao copiar) ou voltou ao jogo. */
export const FITS_CLOSE = "fits.close";
/** A tecla padrão do atalho `open` do manifesto; quem hospeda troca pela que a pessoa escolheu. */
const OPEN_KEY = "Ctrl+Alt+KeyF";

/**
 * A página de fundo das builds: o atalho abre e fecha o painel sobre o jogo, como o mercado. O estado fica aqui, e não
 * no painel, porque o painel fechado está vazio e o motor do overlay o esconde. Não desenha nada.
 */
export function FitsWatch() {
  const [open, setOpen] = useState(false);
  // Sem o atalho, o painel fechado nunca abriria: fica fixo, como os outros.
  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    const accelerator = toElectron(OPEN_KEY);
    const shortcut = accelerator ? desktopAddonShortcut("open") : null;
    if (!accelerator || !shortcut) {
      setPinned(true);
      return;
    }
    return shortcut.listen([accelerator], () => setOpen((current) => !current), (supported) => setPinned(!supported));
  }, []);
  useMessages((message) => {
    if (message.type === FITS_CLOSE) setOpen(false);
  });
  usePublish(FITS_OPEN, open, ["panels"]);
  usePublish(FITS_PINNED, pinned, ["panels"]);
  return null;
}
